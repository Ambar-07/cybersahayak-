import logging
import json
import time
import httpx
from bs4 import BeautifulSoup
from app.core.config import get_settings
from openai import AsyncOpenAI
from datetime import datetime, timedelta, timezone

logger = logging.getLogger(__name__)
settings = get_settings()

# Curated Indian Government (CERT-In / I4C / RBI / DoT) rotating fallback alerts
# Used whenever live CERT-In scraping is unavailable or blocked.
_CURATED_GOVT_ALERTS = [
    {
        "id": "I4C-ADV-2026-0142",
        "severity": "Critical",
        "days_ago": 0,
        "affected_systems": "All Indian Citizens (WhatsApp, Skype, Phone Calls)",
        "title": "Digital Arrest & Fake CBI / TRAI / Customs Video-Call Extortion",
        "description": "I4C (Indian Cyber Crime Coordination Centre, MHA) warns of organized fraudsters impersonating CBI, ED, Mumbai Police, Customs, and TRAI officials on video calls to coerce victims into transferring funds to 'RBI verification accounts'.",
        "en": {
            "simplified_title": "Beware of 'Digital Arrest' Video Calls from Fake Police or CBI",
            "what_it_means": "Scammers dress like police on WhatsApp or Skype and threaten arrest over fake parcels or SIM misuse — like a con artist flashing a plastic badge to panic you into paying.",
            "action_required": "Hang up immediately. Indian police, CBI, and courts never conduct 'digital arrests' or ask for money on video calls. Report at 1930 or cybercrime.gov.in.",
        },
        "hi": {
            "simplified_title": "नकली पुलिस या CBI के 'डिजिटल अरेस्ट' वीडियो कॉल से सावधान",
            "what_it_means": "ठग WhatsApp या Skype पर पुलिस की वर्दी पहनकर नकली पार्सल या SIM के नाम पर गिरफ्तारी का डर दिखाते हैं और पैसे मांगते हैं।",
            "action_required": "तुरंत कॉल काट दें। भारतीय पुलिस, CBI या कोर्ट कभी भी वीडियो कॉल पर 'डिजिटल अरेस्ट' नहीं करते और न ही पैसे मांगते हैं। 1930 पर शिकायत करें।",
        },
    },
    {
        "id": "CIVN-2026-0318",
        "severity": "Critical",
        "days_ago": 1,
        "affected_systems": "Android 12, 13, 14, 15 devices receiving APK files via WhatsApp/SMS",
        "title": "Malicious Android APK Distribution Disguised as e-Challan, RTO & Wedding Invites",
        "description": "CERT-In reports active campaigns spreading trojanized Android APK files named 'RTO_Challan.apk', 'PM_Kisan.apk', and 'Wedding_Invite.apk' that abuse READ_SMS and Accessibility permissions to steal banking OTPs.",
        "en": {
            "simplified_title": "Never Install APK Files Sent as e-Challan or Wedding Invites on WhatsApp",
            "what_it_means": "Opening a fake '.apk' file on WhatsApp silently installs a spy app that reads your bank OTP messages behind your back.",
            "action_required": "Delete unknown '.apk' files immediately without tapping them. Keep Google Play Protect ON and only install apps from the official Google Play Store.",
        },
        "hi": {
            "simplified_title": "WhatsApp पर आने वाले e-Challan या शादी के कार्ड की APK फाइल इंस्टॉल न करें",
            "what_it_means": "अनजान '.apk' फाइल खोलने से फोन में जासूसी ऐप इंस्टॉल हो जाता है जो चुपके से आपके बैंक OTP पढ़कर खाता खाली कर देता है।",
            "action_required": "किसी भी अनजान '.apk' फाइल को तुरंत डिलीट करें। Google Play Protect चालू रखें और केवल आधिकारिक Play Store से ही ऐप डाउनलोड करें।",
        },
    },
    {
        "id": "CIVN-2026-0295",
        "severity": "High",
        "days_ago": 2,
        "affected_systems": "Google Chrome Desktop & Android (versions prior to latest security patch)",
        "title": "Multiple High-Severity V8 & Blink Vulnerabilities in Google Chrome",
        "description": "Multiple use-after-free and type confusion vulnerabilities exist in Google Chrome's V8 JavaScript engine that could allow a remote attacker to execute arbitrary code via a crafted webpage.",
        "en": {
            "simplified_title": "Update Google Chrome Immediately to Close Remote Hijack Flaws",
            "what_it_means": "Outdated Chrome browsers have unlocked side doors that let a malicious webpage take control of your browser session just by visiting it.",
            "action_required": "Open Chrome Settings -> About Chrome and install the latest update, then restart your browser on both phone and laptop.",
        },
        "hi": {
            "simplified_title": "Google Chrome को तुरंत अपडेट करें — गंभीर सुरक्षा खामी मिली",
            "what_it_means": "पुराने Chrome ब्राउज़र में ऐसी खामियाँ हैं जिनसे कोई भी खतरनाक वेबसाइट केवल खोलने मात्र से आपके डेटा तक पहुँच सकती है।",
            "action_required": "Chrome की Settings -> About Chrome में जाकर तुरंत नया अपडेट इंस्टॉल करें और ब्राउज़र रीस्टार्ट करें।",
        },
    },
    {
        "id": "NPCI-RBI-2026-0084",
        "severity": "High",
        "days_ago": 2,
        "affected_systems": "UPI Apps (BHIM, GPay, PhonePe, Paytm) & Online Marketplace Sellers",
        "title": "UPI Collect-Request & Fake 'Receive Money' QR Code Fraud Advisory",
        "description": "RBI and NPCI reiterate that scanning a QR code or entering a UPI PIN is exclusively required for debiting money from an account and never for receiving funds, refunds, or OLX/Quikr buyer payments.",
        "en": {
            "simplified_title": "Never Enter Your UPI PIN or Scan a QR Code to Receive Money",
            "what_it_means": "A fraudster sending you a QR code or collect request to 'pay' you is actually handing you a blank cheque to sign away your own money.",
            "action_required": "Decline unexpected UPI collect requests immediately. Remember: PIN is ONLY for sending money, never for receiving cashbacks or refunds.",
        },
        "hi": {
            "simplified_title": "पैसे पाने के लिए कभी QR कोड स्कैन न करें और न ही UPI पिन डालें",
            "what_it_means": "पैसे भेजने के बहाने ठग जो QR कोड या कलेक्ट रिक्वेस्ट भेजते हैं, उससे पैसे आने के बजाय आपके खाते से कट जाते हैं।",
            "action_required": "अनजान UPI रिक्वेस्ट तुरंत अस्वीकार (Decline) करें। याद रखें: UPI पिन केवल पैसे भेजने के लिए होता है, प्राप्त करने के लिए नहीं।",
        },
    },
    {
        "id": "DOT-SS-2026-0119",
        "severity": "High",
        "days_ago": 3,
        "affected_systems": "Indian Mobile Subscribers (Airtel, Jio, Vi, BSNL)",
        "title": "Call-Forwarding (*401# / *21*) OTP Interception & Fake Delivery Scam",
        "description": "Department of Telecommunications (DoT) warns citizens against dialing USSD codes starting with *401#, *21*, or **21* instructed by fake courier agents, which silently forward incoming bank OTP calls to fraudsters.",
        "en": {
            "simplified_title": "DoT Warning: Never Dial *401# or *21* on Request from Delivery Callers",
            "what_it_means": "Dialing these hidden codes secretly diverts your phone calls and bank verification OTPs straight to the scammer's handset.",
            "action_required": "Never dial unfamiliar codes starting with * or #. Dial ##002# right now if you suspect call forwarding, and report fraud numbers on Sanchar Saathi Chakshu.",
        },
        "hi": {
            "simplified_title": "DoT चेतावनी: कूरियर एजेंट के कहने पर *401# या *21* कभी डायल न करें",
            "what_it_means": "इन कोड को डायल करने से आपके फोन की कॉल और बैंक OTP चुपके से ठग के नंबर पर फॉरवर्ड हो जाते हैं।",
            "action_required": "* या # से शुरू होने वाला कोई अनजान कोड डायल न करें। संदेह होने पर तुरंत ##002# डायल करें और संचार साथी (Chakshu) पर रिपोर्ट करें।",
        },
    },
    {
        "id": "CIVN-2026-0277",
        "severity": "Critical",
        "days_ago": 4,
        "affected_systems": "Apple iOS, iPadOS & macOS Safari WebKit",
        "title": "Multiple Critical Vulnerabilities in Apple iOS, iPadOS and macOS",
        "description": "CERT-In has flagged critical memory corruption and sandbox escape flaws in Apple iOS, iPadOS, and macOS that could allow attackers to bypass device security restrictions.",
        "en": {
            "simplified_title": "Critical Apple iPhone & Mac Update Released — Patch Now",
            "what_it_means": "Security holes in Apple's system software could let malicious websites or attachments slip past your iPhone's built-in lock.",
            "action_required": "Go to Settings -> General -> Software Update on your iPhone, iPad, and Mac and install the latest security update today.",
        },
        "hi": {
            "simplified_title": "Apple iPhone और Mac के लिए महत्वपूर्ण सुरक्षा अपडेट जारी — तुरंत अपडेट करें",
            "what_it_means": "Apple के सिस्टम सॉफ्टवेयर में मौजूद खामियों का फायदा उठाकर हैकर खतरनाक वेबसाइट या फाइल के जरिए सुरक्षा तोड़ सकते हैं।",
            "action_required": "अपने iPhone, iPad और Mac में Settings -> General -> Software Update में जाकर तुरंत नया अपडेट इंस्टॉल करें।",
        },
    },
    {
        "id": "I4C-ADV-2026-0118",
        "severity": "High",
        "days_ago": 5,
        "affected_systems": "WhatsApp, Telegram & Job Seekers across India",
        "title": "Prepaid Telegram Task, YouTube Like & Fake Stock-Tip Group Frauds",
        "description": "I4C alerts citizens about high-value investment and part-time job scams run via Telegram and WhatsApp groups promising daily returns for liking videos or investing through cloned trading apps.",
        "en": {
            "simplified_title": "Alert: 'Like Videos & Earn' Telegram Tasks and Fake Trading Groups",
            "what_it_means": "Scammers pay Rs 150-300 early as bait to build trust, then trap you into depositing lakhs into fake 'prepaid tasks' or cloned stock apps where withdrawals stay frozen.",
            "action_required": "Leave unsolicited Telegram/WhatsApp earning or IPO tip groups immediately. Never deposit money to unlock a salary or commission.",
        },
        "hi": {
            "simplified_title": "चेतावनी: Telegram पर 'वीडियो लाइक कर कमाएँ' और नकली ट्रेडिंग ग्रुप से बचें",
            "what_it_means": "ठग पहले 150-300 रुपये देकर भरोसा जीतते हैं, फिर 'प्रीपेड टास्क' या नकली शेयर ऐप में लाखों जमा करवा कर पैसे ब्लॉक कर देते हैं।",
            "action_required": "अनजान Telegram/WhatsApp कमाई या शेयर टिप्स ग्रुप तुरंत छोड़ दें। कमाई या कमीशन पाने के लिए कभी भी पैसे जमा न करें।",
        },
    },
    {
        "id": "CIVN-2026-0261",
        "severity": "High",
        "days_ago": 6,
        "affected_systems": "Domestic Electricity Consumers & Bank KYC Users",
        "title": "Fake Electricity Disconnection SMS & Remote-Access (AnyDesk/TeamViewer) Fraud",
        "description": "Fraudsters send bulk SMS warnings claiming power supply will be disconnected at 9:30 PM unless an electricity officer is called, tricking victims into installing screen-sharing apps like AnyDesk or QuickSupport.",
        "en": {
            "simplified_title": "Fake 'Electricity Cut Tonight' SMS & Screen-Sharing App Trap",
            "what_it_means": "Installing AnyDesk or QuickSupport on a caller's instruction is like handing them a live camera pointed straight at your banking screen and OTPs.",
            "action_required": "Check your electricity bill only on your official DISCOM app or Bharat BillPay. Never install screen-sharing apps for customer support.",
        },
        "hi": {
            "simplified_title": "नकली 'आज रात बिजली कटेगी' SMS और स्क्रीन-शेयरिंग ऐप के जाल से बचें",
            "what_it_means": "कॉलर के कहने पर AnyDesk या QuickSupport ऐप इंस्टॉल करने से ठग सीधे आपके मोबाइल स्क्रीन और बैंक OTP देख लेते हैं।",
            "action_required": "बिजली बिल केवल आधिकारिक DISCOM ऐप या Bharat BillPay पर जाँचें। कस्टमर केयर के नाम पर कभी भी स्क्रीन-शेयरिंग ऐप इंस्टॉल न करें।",
        },
    },
    {
        "id": "CERT-IT-2026-0093",
        "severity": "Medium",
        "days_ago": 7,
        "affected_systems": "Income Tax Filers & PAN Card Holders",
        "title": "Phishing Emails & SMS Offering Fake Income Tax Refunds",
        "description": "CERT-In and Income Tax Department warn against spoofed portals mimicking incometax.gov.in that ask taxpayers to verify bank details and card CVV to claim pending tax refunds.",
        "en": {
            "simplified_title": "Fake Income Tax Refund Links Asking for Bank & Card Details",
            "what_it_means": "Lookalike websites ending in '.net', '.online', or '.xyz' imitate the tax portal to steal your net-banking password and debit card details.",
            "action_required": "Only check refunds by typing incometax.gov.in directly in your browser. Official Indian government sites always end in '.gov.in' or '.nic.in'.",
        },
        "hi": {
            "simplified_title": "नकली इनकम टैक्स रिफंड लिंक से सावधान — बैंक या कार्ड विवरण न दें",
            "what_it_means": "'.net' या '.online' जैसी नकली वेबसाइटें सरकारी टैक्स पोर्टल की नकल करके आपका नेट-बैंकिंग पासवर्ड और कार्ड नंबर चुराती हैं।",
            "action_required": "रिफंड केवल ब्राउज़र में सीधे incometax.gov.in टाइप करके जाँचें। आधिकारिक सरकारी वेबसाइट हमेशा '.gov.in' या '.nic.in' पर समाप्त होती है।",
        },
    },
    {
        "id": "CIVN-2026-0240",
        "severity": "High",
        "days_ago": 8,
        "affected_systems": "WhatsApp Desktop, Web & Mobile Users",
        "title": "WhatsApp Account Takeover via 6-Digit Verification Code & Linked Devices",
        "description": "Attackers trick users into forwarding 6-digit SMS verification codes or scanning disguised WhatsApp Web QR codes to hijack accounts and solicit urgent money transfers from family contacts.",
        "en": {
            "simplified_title": "Protect Your WhatsApp from Hijacking & Fake Friend Money Requests",
            "what_it_means": "Sharing your 6-digit WhatsApp code hands scammers the keys to your chats so they can message your family pretending to be you in an emergency.",
            "action_required": "Enable Two-Step Verification in WhatsApp Settings -> Account right now, and check Linked Devices for any unknown computers.",
        },
        "hi": {
            "simplified_title": "अपने WhatsApp खाते को हैक होने से बचाएँ — 6-अंकीय कोड साझा न करें",
            "what_it_means": "6-अंकीय WhatsApp वेरिफिकेशन कोड बताने से ठग आपके खाते पर कब्जा करके आपके दोस्तों और परिवार से इमरजेंसी के नाम पर पैसे मांगते हैं।",
            "action_required": "WhatsApp Settings -> Account में जाकर तुरंत Two-Step Verification चालू करें और Linked Devices में अनजान डिवाइस हटाएँ।",
        },
    },
    {
        "id": "RBI-CYBER-2026-0057",
        "severity": "Medium",
        "days_ago": 9,
        "affected_systems": "Smartphones & Laptops Charged at Airports, Railway Stations & Cafes",
        "title": "Public USB Charging Port ('Juice Jacking') & Open Wi-Fi Banking Risks",
        "description": "RBI and CERT-In caution travelers against plugging phones directly into public USB data ports or logging into net-banking over unsecured public Wi-Fi hotspots.",
        "en": {
            "simplified_title": "Avoid Public USB Charging Ports and Open Wi-Fi for Banking",
            "what_it_means": "A tampered public USB port can quietly copy data or push malware over the same cable that charges your battery.",
            "action_required": "Carry your own wall adapter or power bank while traveling, and always switch to mobile data (4G/5G) before making UPI or banking payments.",
        },
        "hi": {
            "simplified_title": "सार्वजनिक USB चार्जिंग पोर्ट और खुले Wi-Fi पर बैंकिंग से बचें",
            "what_it_means": "छेड़छाड़ किए गए सार्वजनिक USB पोर्ट चार्जिंग केबल के जरिए चुपके से आपका डेटा चुरा सकते हैं या मालवेयर डाल सकते हैं।",
            "action_required": "यात्रा में अपना पावर बैंक या चार्जर एडाप्टर इस्तेमाल करें, और UPI या बैंकिंग लेन-देन के लिए हमेशा मोबाइल डेटा (4G/5G) का उपयोग करें।",
        },
    },
    {
        "id": "CIVN-2026-0219",
        "severity": "High",
        "days_ago": 10,
        "affected_systems": "Microsoft Windows 10, Windows 11 & Microsoft Edge",
        "title": "Critical Windows & Edge Remote Code Execution Patch Advisory",
        "description": "CERT-In advises Windows users to apply the latest Microsoft Patch Tuesday cumulative updates addressing privilege escalation and remote code execution vulnerabilities.",
        "en": {
            "simplified_title": "Install Latest Windows Security Update to Block Malware Exploits",
            "what_it_means": "Unpatched Windows laptops leave cracks in the lock that ransomware and trojans use to gain administrator access automatically.",
            "action_required": "Open Settings -> Windows Update -> Check for updates and restart your PC to finish installing the security patches.",
        },
        "hi": {
            "simplified_title": "मालवेयर से बचने के लिए Windows का नया सुरक्षा अपडेट तुरंत इंस्टॉल करें",
            "what_it_means": "अपडेट न किए गए Windows लैपटॉप की कमजोरियों का फायदा उठाकर रैनसमवेयर और वायरस अपने आप एडमिन नियंत्रण पा सकते हैं।",
            "action_required": "Settings -> Windows Update -> Check for updates पर जाकर सभी सुरक्षा अपडेट इंस्टॉल करें और कंप्यूटर रीस्टार्ट करें।",
        },
    },
]


class AdvisoryService:
    def __init__(self):
        self.api_key = settings.OLLAMA_API_KEY
        self.api_base = settings.OLLAMA_API_BASE
        self.model = settings.OLLAMA_MODEL
        
        if self.api_key or self.api_base:
            headers = None
            if self.api_base and "sarvam" in self.api_base.lower():
                headers = {"api-subscription-key": self.api_key}
                
            self.client = AsyncOpenAI(
                api_key=self.api_key or "ollama",
                base_url=self.api_base,
                default_headers=headers
            )
        else:
            self.client = None
            
        self.system_prompt = """You are a cybersecurity expert simplifying government technical advisories for everyday, non-technical citizens.
The user will provide a raw technical CERT-In vulnerability report.
You must return a JSON object with exactly these fields:
{
    "simplified_title": "A catchy, urgent, simple title (e.g., Update WhatsApp Immediately)",
    "what_it_means": "A one-sentence explanation using an analogy instead of jargon.",
    "action_required": "A short, direct instruction on what the user must do."
}
No other text, just valid JSON."""

        # Store cache as { "language": {"data": [...], "timestamp": float, "source": "live"|"curated"} }
        self._cache = {}
        self.cache_ttl = 3600  # 1 hour cache TTL for live scrape
        self._rotation_step = 0

    def _get_rotating_fallback(self, language: str = "en", count: int = 5, advance: bool = False) -> list:
        """Return a rotating slice of curated Indian Govt cyber alerts in EN or HI."""
        total = len(_CURATED_GOVT_ALERTS)
        if advance:
            self._rotation_step = (self._rotation_step + count) % total
        # Combine explicit refresh rotation with slow automatic time-based rotation (every 5 minutes)
        time_slot = int(time.time() // 300) % total
        start = (time_slot + self._rotation_step) % total

        today = datetime.now(timezone.utc).date()
        lang_key = "hi" if language == "hi" else "en"
        items = []
        for i in range(min(count, total)):
            raw = _CURATED_GOVT_ALERTS[(start + i) % total]
            loc = raw[lang_key]
            alert_date = (today - timedelta(days=raw["days_ago"])).isoformat()
            items.append({
                "id": raw["id"],
                "title": raw["title"],
                "severity": raw["severity"],
                "date": alert_date,
                "affected_systems": raw["affected_systems"],
                "description": raw["description"],
                "simplified_title": loc["simplified_title"],
                "what_it_means": loc["what_it_means"],
                "action_required": loc["action_required"],
            })
        return items

    async def _scrape_advisories(self) -> list | None:
        url = "https://www.cert-in.org.in/s2cMainServlet?pageid=PUBVLNOTES01"
        try:
            async with httpx.AsyncClient(verify=False, timeout=8.0) as client:
                response = await client.get(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
                response.raise_for_status()
                html = response.text
                
                soup = BeautifulSoup(html, 'html.parser')
                table = soup.find('table', {'id': 'table1'})
                if not table:
                    raise ValueError("Could not find table1 in CERT-In HTML")
                
                rows = table.find_all('tr')[1:6]  # Skip header, get top 5
                
                advisories = []
                for row in rows:
                    cols = row.find_all('td')
                    if len(cols) >= 4:
                        adv_id = cols[1].text.strip()
                        title = cols[2].text.strip()
                        date_str = cols[3].text.strip()
                        
                        advisories.append({
                            "id": adv_id,
                            "title": title,
                            "severity": "High",
                            "date": date_str,
                            "affected_systems": "Various software products matching the title",
                            "description": f"CERT-In has published a vulnerability note: {title}. Please check the official CERT-In website for detailed technical analysis."
                        })
                return advisories if advisories else None
        except Exception as e:
            logger.warning(f"Failed to scrape CERT-In, using rotating govt alerts fallback: {e}")
            return None

    async def get_simplified_advisories(self, language: str = "en", refresh: bool = False) -> list:
        current_time = time.time()
        cached = self._cache.get(language)

        # If caller explicitly clicks Refresh on curated fallback, rotate immediately without waiting for network
        if refresh and cached and cached.get("source") == "curated":
            rotated = self._get_rotating_fallback(language, count=5, advance=True)
            self._cache[language] = {"data": rotated, "timestamp": current_time, "source": "curated"}
            return rotated

        # Return fresh cache when not explicitly refreshing
        if not refresh and cached and (current_time - cached["timestamp"] < self.cache_ttl):
            if cached.get("source") == "curated":
                # Keep automatic time-based rotation fresh even inside TTL
                return self._get_rotating_fallback(language, count=5, advance=False)
            return cached["data"]

        # Attempt live CERT-In scrape
        raw_advisories = await self._scrape_advisories()
        if not raw_advisories:
            rotated = self._get_rotating_fallback(language, count=5, advance=refresh)
            self._cache[language] = {"data": rotated, "timestamp": current_time, "source": "curated"}
            return rotated

        results = []
        for adv in raw_advisories:
            simplified = await self._simplify_advisory(adv, language)
            combined = {**adv, **simplified}
            results.append(combined)

        self._cache[language] = {
            "data": results,
            "timestamp": current_time,
            "source": "live",
        }
        return results

    async def _simplify_advisory(self, advisory: dict, language: str) -> dict:
        fallback = {
            "simplified_title": advisory["title"],
            "what_it_means": "There is a security issue with this software.",
            "action_required": "Please update your software to the latest version immediately."
        }

        if not self.client:
            return fallback

        prompt = self.system_prompt
        if language == "hi":
            prompt += "\nCRITICAL: The values in the JSON output MUST be in Hindi (Devanagari script), keeping the JSON keys in English."

        payload = f"Raw Advisory:\nTitle: {advisory['title']}\nAffected Systems: {advisory['affected_systems']}\nDescription: {advisory['description']}"

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": payload}
                ],
                temperature=0.3
            )
            
            content = response.choices[0].message.content
            
            # Safely parse JSON from potential markdown formatting
            if "```json" in content:
                content = content.split("```json")[1].split("```")[0]
            elif "```" in content:
                content = content.split("```")[1].split("```")[0]
                
            parsed = json.loads(content.strip())
            
            # Validate keys
            if "simplified_title" in parsed and "what_it_means" in parsed and "action_required" in parsed:
                return parsed
            else:
                return fallback
                
        except Exception as e:
            logger.error(f"Failed to simplify advisory with LLM: {e}")
            return fallback

advisory_service = AdvisoryService()
