from fastapi import APIRouter, HTTPException, Depends
import logging
from app.services.chat_service import chat_service
import json
from sqlalchemy.orm import Session
from sqlalchemy import desc
from datetime import datetime, timezone, timedelta
from app.core.database import get_db
from app.routes.auth import get_current_user
from app.models.orm import GameProfileORM, UserORM
from pydantic import BaseModel
from typing import List

router = APIRouter()
logger = logging.getLogger(__name__)

class ScoreSubmission(BaseModel):
    score: int
    round_number: int

def get_generation_prompt(difficulty: int, language: str = "en") -> str:
    lang_instruction = ""
    if language == "hi":
        lang_instruction = "\nCRITICAL INSTRUCTION: Generate the ENTIRE scenario, including the title, description, message body, and explanation reasons, entirely in Hindi (Devanagari script). Ensure the Hindi is natural and conversational."

    return f"""
You are a cybersecurity training scenario generator. Generate a unique, realistic scam scenario for an everyday internet user.{lang_instruction}
Output strictly and ONLY a valid JSON object. Do not include markdown code blocks (like ```json), just raw JSON.

The difficulty level is {difficulty} out of 10. 
At level 1, make the scam obvious (glaring typos, highly suspicious URLs).
At level 5, make the scam subtle (slight misspellings like 'rn' instead of 'm', realistic sender names).
At level 10, make it a highly sophisticated spear-phishing or social engineering attack.

The JSON format MUST be exactly:
{{
  "type": "sms" | "email" | "whatsapp" | "instagram" | "popup",
  "title": "A short engaging title",
  "description": "Short instruction (e.g. 'Can you spot the red flags in this message?')",
  "content": {{
    "sender": "string (e.g. sender name/number/email/handle)",
    "subject": "string (only for email)",
    "body": "The main text of the message. Include exactly 3-4 subtle scam 'red flags' within this body text."
  }},
  "flags": [
    {{
      "id": "f1",
      "text": "Exact substring from the content.body or content.sender that is suspicious",
      "reason": "Explain simply why this is a red flag to a 5-year-old."
    }}
  ]
}}

Make sure the `text` in `flags` EXACTLY matches a substring in the generated `content.sender`, `content.subject`, or `content.body`. 
Ensure the scenario is realistic and specifically tailored for users in India (e.g., fake SBI/HDFC bank alerts, India Post delivery scams, Flipkart/Amazon India sales, electricity bill payment via WhatsApp, UPI pin scams, TRAI block warnings, using INR (₹), or phone numbers starting with +91).
"""

_CURATED_SCENARIOS = {
    "en": [
        {
            "type": "sms",
            "title": "Electricity Disconnection Threat",
            "description": "Spot the 3 red flags in this urgent utility SMS.",
            "content": {
                "sender": "+91 98201 44719",
                "body": "Dear Consumer, your electricity power will be disconnected tonight at 9:30 PM because your previous month bill was not updated. Immediately call Electricity Officer on 9820144719 or pay at http://bijli-bill-update.xyz/pay"
            },
            "flags": [
                {"id": "f1", "text": "+91 98201 44719", "reason": "Real utilities send SMS from 6-letter header IDs (like VM-BSES), never a personal 10-digit mobile number."},
                {"id": "f2", "text": "disconnected tonight at 9:30 PM", "reason": "Artificial late-night urgency is used to make you panic and pay without verifying."},
                {"id": "f3", "text": "http://bijli-bill-update.xyz/pay", "reason": "Unofficial .xyz domain without HTTPS. Never enter banking details on unknown links."}
            ]
        },
        {
            "type": "sms",
            "title": "SBI YONO KYC Suspension",
            "description": "Spot the 3 red flags in this banking alert.",
            "content": {
                "sender": "+91 81045 99210",
                "body": "ALERT: Your SBI YONO account has been blocked due to pending PAN KYC. Update within 2 hours to avoid permanent closure: http://sbi-yono-kyc.online/verify"
            },
            "flags": [
                {"id": "f1", "text": "+91 81045 99210", "reason": "Banks never send KYC alerts from regular 10-digit mobile numbers."},
                {"id": "f2", "text": "within 2 hours", "reason": "Tight deadlines pressure victims into skipping official bank app verification."},
                {"id": "f3", "text": "http://sbi-yono-kyc.online/verify", "reason": "Fake domain impersonating SBI. Official SBI domains end in onlinesbi.sbi or sbi.co.in."}
            ]
        },
        {
            "type": "whatsapp",
            "title": "Part-Time YouTube Task Scam",
            "description": "Spot the 3 red flags in this forwarded job offer.",
            "content": {
                "sender": "HR Priya (Work From Home)",
                "body": "Hello! Earn Rs. 5,000 to Rs. 15,000 daily by simply liking YouTube videos from home. No experience needed! Join our Telegram task group and deposit Rs. 1,000 refundable registration fee to unlock VIP tasks: https://t.me/vip-task-earn99"
            },
            "flags": [
                {"id": "f1", "text": "Rs. 5,000 to Rs. 15,000 daily", "reason": "Unrealistic daily payouts for trivial clicks are the #1 sign of prepaid task scams."},
                {"id": "f2", "text": "deposit Rs. 1,000 refundable", "reason": "Legitimate employers never ask you to deposit money to unlock salary or tasks."},
                {"id": "f3", "text": "https://t.me/vip-task-earn99", "reason": "Scammers move victims to unmoderated Telegram groups to run pig-butchering task loops."}
            ]
        },
        {
            "type": "email",
            "title": "Income Tax Refund Phishing",
            "description": "Spot the 3 red flags in this tax refund email.",
            "content": {
                "sender": "refunds@incometax-india-portal.net",
                "subject": "URGENT: Claim Your Approved Rs. 24,850 Tax Refund",
                "body": "Dear Taxpayer, your Income Tax refund of Rs. 24,850 is approved. Submit your NetBanking password and ATM PIN on our portal within 24 hours to receive credit: http://it-refund-claim.top/login"
            },
            "flags": [
                {"id": "f1", "text": "refunds@incometax-india-portal.net", "reason": "Official Indian government emails end in .gov.in, never .net."},
                {"id": "f2", "text": "NetBanking password and ATM PIN", "reason": "No tax department or bank ever asks for your password or ATM PIN to credit a refund."},
                {"id": "f3", "text": "http://it-refund-claim.top/login", "reason": "Suspicious .top phishing link designed to harvest banking credentials."}
            ]
        },
        {
            "type": "whatsapp",
            "title": "Digital Arrest / Customs Notice",
            "description": "Spot the 3 red flags in this intimidation message.",
            "content": {
                "sender": "CBI Cyber Cell Officer",
                "body": "OFFICIAL NOTICE: A parcel in your Aadhaar name containing illegal items was seized at Mumbai Customs. Stay on Skype video call under Digital Arrest and transfer Rs. 50,000 to RBI verification account immediately or police will arrest you."
            },
            "flags": [
                {"id": "f1", "text": "Stay on Skype video call under Digital Arrest", "reason": "There is NO such thing as 'Digital Arrest' under Indian law. Police never conduct arrests over video calls."},
                {"id": "f2", "text": "transfer Rs. 50,000 to RBI verification account", "reason": "RBI and police never ask citizens to transfer money to 'verify' innocence."},
                {"id": "f3", "text": "immediately or police will arrest you", "reason": "Fear and isolation tactics are used to stop you from calling family or 1930."}
            ]
        },
        {
            "type": "sms",
            "title": "India Post Customs Hold",
            "description": "Spot the 3 red flags in this delivery SMS.",
            "content": {
                "sender": "+44 7700 900077",
                "body": "India Post: Your parcel is held at warehouse due to incomplete address. Update address and pay Rs. 25 redelivery fee here: http://indiapost-track-in.click/pay"
            },
            "flags": [
                {"id": "f1", "text": "+44 7700 900077", "reason": "Foreign (+44 UK) number claiming to be India Post."},
                {"id": "f2", "text": "pay Rs. 25 redelivery fee", "reason": "Small fee lures are used to steal your full debit/credit card details and OTP."},
                {"id": "f3", "text": "http://indiapost-track-in.click/pay", "reason": "Fake .click domain. Official India Post site is indiapost.gov.in."}
            ]
        },
        {
            "type": "instagram",
            "title": "Fake Brand Giveaway DM",
            "description": "Spot the 3 red flags in this Instagram DM.",
            "content": {
                "sender": "@flipkart_official_win_2026",
                "body": "Congrats! You won an iPhone 16 Pro in our anniversary draw. Scan the QR code we sent and enter your UPI PIN to receive the Rs. 99,999 cash equivalent instantly!"
            },
            "flags": [
                {"id": "f1", "text": "@flipkart_official_win_2026", "reason": "Unverified lookalike handle with extra words like '_win_2026'."},
                {"id": "f2", "text": "Scan the QR code", "reason": "Scanning a QR code sends money OUT of your account; you never scan a QR to receive money."},
                {"id": "f3", "text": "enter your UPI PIN to receive", "reason": "UPI PIN is ONLY required to pay money, never to receive a prize or refund."}
            ]
        },
        {
            "type": "popup",
            "title": "Fake Tech Support Virus Alert",
            "description": "Spot the 3 red flags in this browser popup.",
            "content": {
                "sender": "WINDOWS DEFENDER CRITICAL ERROR #0x882",
                "body": "Your PC is infected with 5 banking trojans! Your photos and bank accounts will be deleted in 60 seconds. Download AnyDesk immediately and call Microsoft Support on +91 90001 12345."
            },
            "flags": [
                {"id": "f1", "text": "deleted in 60 seconds", "reason": "Fake countdown timers are classic scareware tactics in web popups."},
                {"id": "f2", "text": "Download AnyDesk immediately", "reason": "Scammers use remote-access apps like AnyDesk/TeamViewer to take full control of your device and banking apps."},
                {"id": "f3", "text": "+91 90001 12345", "reason": "Microsoft never displays personal mobile numbers inside browser popups."}
            ]
        }
    ],
    "hi": [
        {
            "type": "sms",
            "title": "बिजली कनेक्शन काटने की धमकी",
            "description": "इस नकली बिजली बिल SMS में 3 खतरे के निशान (Red Flags) पहचानें।",
            "content": {
                "sender": "+91 98201 44719",
                "body": "प्रिय उपभोक्ता, आपका बिजली कनेक्शन आज रात 9:30 बजे काट दिया जाएगा क्योंकि पिछले महीने का बिल अपडेट नहीं हुआ है। तुरंत बिजली अधिकारी को कॉल करें या यहां भुगतान करें: http://bijli-bill-update.xyz/pay"
            },
            "flags": [
                {"id": "f1", "text": "+91 98201 44719", "reason": "असली बिजली विभाग कभी भी निजी 10 अंकों के मोबाइल नंबर से संदेश नहीं भेजता।"},
                {"id": "f2", "text": "आज रात 9:30 बजे काट दिया जाएगा", "reason": "जल्दबाजी और डर पैदा करना ठगों का सबसे बड़ा तरीका है।"},
                {"id": "f3", "text": "http://bijli-bill-update.xyz/pay", "reason": "यह एक नकली .xyz वेबसाइट है। अनजान लिंक पर कभी भुगतान न करें।"}
            ]
        },
        {
            "type": "sms",
            "title": "SBI YONO KYC बंद होने का झांसा",
            "description": "इस नकली बैंक अलर्ट में 3 खतरे के निशान पहचानें।",
            "content": {
                "sender": "+91 81045 99210",
                "body": "चेतावनी: पैन KYC अधूरा होने के कारण आपका SBI YONO खाता बंद कर दिया गया है। 2 घंटे के भीतर अपडेट करें: http://sbi-yono-kyc.online/verify"
            },
            "flags": [
                {"id": "f1", "text": "+91 81045 99210", "reason": "बैंक कभी निजी मोबाइल नंबर से KYC लिंक नहीं भेजते।"},
                {"id": "f2", "text": "2 घंटे के भीतर", "reason": "कम समय की धमकी देकर आपको बिना सोचे लिंक पर क्लिक करने के लिए मजबूर किया जाता है।"},
                {"id": "f3", "text": "http://sbi-yono-kyc.online/verify", "reason": "यह नकली वेबसाइट है। बैंक के असली काम केवल आधिकारिक ऐप से करें।"}
            ]
        },
        {
            "type": "whatsapp",
            "title": "डिजिटल अरेस्ट और कस्टम्स धमकी",
            "description": "इस फर्जी पुलिस संदेश में 3 खतरे के निशान पहचानें।",
            "content": {
                "sender": "CBI साइबर सेल अधिकारी",
                "body": "आधिकारिक नोटिस: आपके आधार से जुड़े पार्सल में अवैध सामान मिला है। तुरंत वीडियो कॉल पर डिजिटल अरेस्ट में रहें और जांच के लिए Rs. 50,000 RBI खाते में भेजें वरना पुलिस गिरफ्तार कर लेगी।"
            },
            "flags": [
                {"id": "f1", "text": "वीडियो कॉल पर डिजिटल अरेस्ट", "reason": "भारतीय कानून में 'डिजिटल अरेस्ट' जैसी कोई चीज नहीं होती।"},
                {"id": "f2", "text": "Rs. 50,000 RBI खाते में भेजें", "reason": "पुलिस या RBI कभी भी जांच के नाम पर पैसे ट्रांसफर करने को नहीं कहते।"},
                {"id": "f3", "text": "वरना पुलिस गिरफ्तार कर लेगी", "reason": "गिरफ्तारी का डर दिखाकर आपको परिवार या 1930 पर कॉल करने से रोका जाता है।"}
            ]
        }
    ]
}

def _validate_flags(scenario: dict) -> dict:
    """Keep only flags whose text actually appears in sender, subject, or body (case-insensitive)."""
    content = scenario.get("content", {})
    haystack = " ".join([
        str(content.get("sender", "")),
        str(content.get("subject", "")),
        str(content.get("body", ""))
    ]).lower()
    valid = [f for f in scenario.get("flags", []) if f.get("text") and f["text"].lower() in haystack]
    return {**scenario, "flags": valid}

def _get_curated_scenario(difficulty: int = 1, language: str = "en") -> dict:
    bank = _CURATED_SCENARIOS.get(language) or _CURATED_SCENARIOS["en"]
    idx = max(difficulty - 1, 0) % len(bank)
    return _validate_flags(bank[idx])

@router.get("/scenario")
async def get_scam_scenario(difficulty: int = 1, language: str = "en", use_ai: bool = False):
    # shortcut: serves curated bank by default for 0ms latency; pass use_ai=true for live LLM generation
    if not use_ai or not chat_service.client:
        return _get_curated_scenario(difficulty, language)

    try:
        response = await chat_service.client.chat.completions.create(
            model=chat_service.model,
            messages=[
                {"role": "system", "content": get_generation_prompt(difficulty, language)},
                {"role": "user", "content": f"Generate a completely unique and highly realistic scam scenario right now (Difficulty: {difficulty}/10). Do not use generic examples. Make it highly specific to the Indian context."}
            ],
            temperature=0.9,
            max_tokens=800
        )
        
        reply = response.choices[0].message.content.strip()
        
        if reply.startswith("```json"):
            reply = reply.replace("```json", "", 1)
        if reply.endswith("```"):
            reply = reply[:-3]
            
        data = _validate_flags(json.loads(reply.strip()))
        return data if data["flags"] else _get_curated_scenario(difficulty, language)
        
    except json.JSONDecodeError as e:
        logger.error(f"Failed to parse LLM JSON output: {e}\nRaw output: {reply}")
        return _get_curated_scenario(difficulty, language)
    except Exception as e:
        logger.error(f"Failed to generate scenario: {e}")
        return _get_curated_scenario(difficulty, language)

@router.post("/score")
def submit_score(
    data: ScoreSubmission,
    db: Session = Depends(get_db),
    current_user: UserORM = Depends(get_current_user)
):
    profile = db.query(GameProfileORM).filter(GameProfileORM.user_id == current_user.id).first()
    
    now = datetime.now(timezone.utc)
    
    if not profile:
        profile = GameProfileORM(
            user_id=current_user.id,
            total_score=data.score,
            highest_round=data.round_number,
            current_streak=1,
            last_played_at=now,
            badges=["rookie_scout"]
        )
        db.add(profile)
    else:
        profile.total_score += data.score
        if data.round_number > profile.highest_round:
            profile.highest_round = data.round_number
        
        # Streak logic
        if profile.last_played_at:
            delta_days = (now.date() - profile.last_played_at.date()).days
            if delta_days == 1:
                profile.current_streak += 1
            elif delta_days > 1:
                profile.current_streak = 1
        else:
            profile.current_streak = 1
            
        profile.last_played_at = now
        
        # Badge Logic
        badges = list(profile.badges) if profile.badges else []
        if profile.highest_round >= 5 and "phish_buster" not in badges:
            badges.append("phish_buster")
        if profile.highest_round >= 10 and "scam_sniper" not in badges:
            badges.append("scam_sniper")
        if profile.current_streak >= 3 and "streak_master" not in badges:
            badges.append("streak_master")
            
        profile.badges = badges

    db.commit()
    return {"message": "Score updated successfully", "badges": profile.badges, "streak": profile.current_streak}

@router.get("/leaderboard")
def get_leaderboard(db: Session = Depends(get_db)):
    top_profiles = db.query(GameProfileORM, UserORM.username)\
        .join(UserORM, GameProfileORM.user_id == UserORM.id)\
        .order_by(desc(GameProfileORM.total_score))\
        .limit(10)\
        .all()
        
    return [
        {
            "username": username,
            "total_score": profile.total_score,
            "highest_round": profile.highest_round,
            "badges": profile.badges,
            "streak": profile.current_streak
        }
        for profile, username in top_profiles
    ]

@router.get("/profile")
def get_game_profile(
    db: Session = Depends(get_db),
    current_user: UserORM = Depends(get_current_user)
):
    profile = db.query(GameProfileORM).filter(GameProfileORM.user_id == current_user.id).first()
    if not profile:
        return {
            "total_score": 0,
            "highest_round": 1,
            "current_streak": 0,
            "badges": []
        }
    return {
        "total_score": profile.total_score,
        "highest_round": profile.highest_round,
        "current_streak": profile.current_streak,
        "badges": profile.badges
    }
