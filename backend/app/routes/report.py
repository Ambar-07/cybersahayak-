"""
CyberSahayak - Reporting Routes  (DB-injected)
Added `db: Session = Depends(get_db)` to all endpoints.
Response shapes are completely unchanged.
"""
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.orm import UserORM
from app.models.report import Report, ReportGenerateRequest, ReportListResponse
from app.services import report_service
from app.services.chat_service import chat_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/reports", tags=["Reporting"])

_SCENARIO_MAP = {
    "UPI / Online Banking Fraud": "phishing",
    "Electricity Bill / KYC Phishing Scam": "phishing",
    "Digital Arrest / Police Impersonation": "social_engineering",
    "Part-Time Job / Telegram Task Fraud": "social_engineering",
    "Social Media / Account Takeover": "unauthorised_access",
    "Malicious APK / Malware Attack": "malware",
    "Ransomware / Online Blackmail": "ransomware",
}


class AIExtractRequest(BaseModel):
    description: str = Field(..., min_length=10, max_length=4000)


def _regex_extract_complaint(text: str) -> dict:
    """Deterministic fallback extractor so complaint auto-fill never fails offline."""
    lower = text.lower()
    today = datetime.now(timezone.utc).date()
    inc_date = (today - timedelta(days=1)) if re.search(r"\b(yesterday|kal)\b", lower) else today
    date_match = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", text)
    if date_match:
        inc_date = date_match.group(1)
    else:
        inc_date = inc_date.isoformat()

    upi_m = re.search(r"\b([a-zA-Z0-9.\-_]{2,120}@[a-zA-Z]{2,40})\b", text)
    upi = upi_m.group(1) if upi_m and not any(upi_m.group(1).lower().endswith(t) for t in (".com", ".in", ".org", ".net")) else ""
    amt_m = re.search(r"(?:Rs\.?|INR|₹|rupees?)\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)", text, re.IGNORECASE)
    utr_m = re.search(
        r"\b(?:UTR|Txn|Ref(?:erence)?)(?:\s+(?:number|no|num|id))?(?:\s+is)?[\s#.:-]*((?=[A-Za-z0-9]*\d{6})[A-Za-z0-9]{8,22})\b",
        text,
        re.IGNORECASE,
    )
    acc_m = re.search(r"(?:account|acc|a/c|acct)(?:\s+(?:number|no|num))?[\s#.:]*(\d{9,18})", text, re.IGNORECASE)
    urls = re.findall(r"https?://[^\s\"'<>]+", text, re.IGNORECASE)
    phones = re.findall(r"(?:\+91[\s\-]?)?[6-9]\d{9}\b", text)
    contacts = list(dict.fromkeys(urls + phones))

    if any(k in lower for k in ("bijli", "electricity", "kyc", "pan", "discom")):
        scenario = "Electricity Bill / KYC Phishing Scam"
    elif any(k in lower for k in ("digital arrest", "cbi", "customs", "police", "trai")):
        scenario = "Digital Arrest / Police Impersonation"
    elif any(k in lower for k in ("telegram", "youtube", "task", "part-time", "job")):
        scenario = "Part-Time Job / Telegram Task Fraud"
    elif any(k in lower for k in ("apk", "malware", "virus", "anydesk")):
        scenario = "Malicious APK / Malware Attack"
    elif any(k in lower for k in ("ransom", "blackmail", "extort", "sextort")):
        scenario = "Ransomware / Online Blackmail"
    elif any(k in lower for k in ("instagram", "facebook", "whatsapp hack", "hacked", "account takeover")):
        scenario = "Social Media / Account Takeover"
    else:
        scenario = "UPI / Online Banking Fraud"

    return {
        "cityState": "",
        "address": "",
        "mobile": "",
        "scenarioLabel": scenario,
        "incidentType": _SCENARIO_MAP[scenario],
        "incidentDate": inc_date,
        "narrative": text.strip(),
        "amount": amt_m.group(1) if amt_m else "",
        "upi": upi,
        "account": acc_m.group(1) if acc_m else "",
        "utr": utr_m.group(1) if utr_m else "",
        "suspectContact": ", ".join(contacts[:3]),
    }


@router.post("/ai-extract", summary="Extract structured 1930 complaint fields from free-text description using AI")
async def ai_extract_complaint(
    payload: AIExtractRequest,
    current_user: UserORM = Depends(get_current_user),
):
    fallback = _regex_extract_complaint(payload.description)
    if not chat_service.client:
        return {"source": "regex", "fields": fallback}

    today_str = datetime.now(timezone.utc).date().isoformat()
    allowed = ", ".join(f'"{k}"' for k in _SCENARIO_MAP.keys())
    system_prompt = f"""You are an Indian Cyber Crime Complaint drafting assistant for NCCRP 1930.
Today's date is {today_str}.
Extract structured complaint details from the citizen's raw incident description (which may be in English, Hindi, or Hinglish).
Return ONLY a valid raw JSON object (no markdown fences) with these exact string keys:
{{
  "cityState": "City, State mentioned by user or empty string",
  "address": "Residential address if explicitly mentioned, else empty string",
  "mobile": "Complainant's own mobile number ONLY if explicitly mentioned as theirs, else empty string",
  "scenarioLabel": "Exact best match from: [{allowed}]",
  "incidentDate": "YYYY-MM-DD (resolve relative words like yesterday/kal using today={today_str})",
  "narrative": "Clear, formal, factual first-person English Statement of Facts suitable for an Indian Police Station / 1930 complaint. Preserve all exact dates, amounts, and events without inventing facts.",
  "amount": "Numeric amount defrauded without currency symbol (e.g. 18,500) or empty string",
  "upi": "Suspect UPI ID / VPA if mentioned or empty string",
  "account": "Suspect bank account number if mentioned or empty string",
  "utr": "Transaction UTR / Reference ID if mentioned or empty string",
  "suspectContact": "Suspect URL(s) and/or suspect phone number(s), comma-separated, or empty string"
}}
Never invent names, phone numbers, UTRs, or addresses not present in the user's text."""

    try:
        response = await chat_service.client.chat.completions.create(
            model=chat_service.model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": payload.description},
            ],
            temperature=0.1,
            max_tokens=700,
        )
        raw = response.choices[0].message.content.strip()
        raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.DOTALL).strip()
        m = re.search(r"\{.*\}", raw, flags=re.DOTALL)
        ai_data = json.loads(m.group(0) if m else raw)

        scenario = ai_data.get("scenarioLabel")
        if scenario not in _SCENARIO_MAP:
            scenario = fallback["scenarioLabel"]

        merged = {
            "cityState": str(ai_data.get("cityState") or "").strip(),
            "address": str(ai_data.get("address") or "").strip(),
            "mobile": str(ai_data.get("mobile") or "").strip(),
            "scenarioLabel": scenario,
            "incidentType": _SCENARIO_MAP[scenario],
            "incidentDate": str(ai_data.get("incidentDate") or fallback["incidentDate"]).strip(),
            "narrative": str(ai_data.get("narrative") or fallback["narrative"]).strip(),
            "amount": str(ai_data.get("amount") or fallback["amount"]).strip(),
            "upi": str(ai_data.get("upi") or fallback["upi"]).strip(),
            "account": str(ai_data.get("account") or fallback["account"]).strip(),
            "utr": str(ai_data.get("utr") or fallback["utr"]).strip(),
            "suspectContact": str(ai_data.get("suspectContact") or fallback["suspectContact"]).strip(),
        }
        return {"source": "ai", "fields": merged}
    except Exception as exc:
        logger.warning("AI complaint extraction failed, falling back to regex: %s", exc)
        return {"source": "regex", "fields": fallback}


@router.post("", response_model=Report, status_code=status.HTTP_201_CREATED,
             summary="Generate a consolidated incident report")
async def generate_report(payload: ReportGenerateRequest, db: Session = Depends(get_db), current_user: UserORM = Depends(get_current_user)) -> Report:
    try:
        return report_service.generate_report(payload, db)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("", response_model=ReportListResponse, summary="List all generated reports")
async def list_reports(db: Session = Depends(get_db)) -> ReportListResponse:
    reports = report_service.list_reports(db)
    return ReportListResponse(total=len(reports), reports=reports)


@router.get("/{report_id}", response_model=Report, summary="Get a report by ID (JSON)")
async def get_report(report_id: UUID, db: Session = Depends(get_db)) -> Report:
    report = report_service.get_report(report_id, db)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Report '{report_id}' not found.")
    return report


@router.get("/{report_id}/export/markdown", response_class=PlainTextResponse,
            summary="Export report as Markdown")
async def export_markdown(report_id: UUID, db: Session = Depends(get_db)) -> str:
    md = report_service.export_markdown(report_id, db)
    if md is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Report '{report_id}' not found.")
    return md
@router.get("/{report_id}/export/nccrp", response_class=PlainTextResponse,
            summary="Export report as NCCRP Complaint Dossier Markdown")
async def export_nccrp(report_id: UUID, db: Session = Depends(get_db)) -> str:
    md = report_service.export_nccrp_dossier(report_id, db)
    if md is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Report '{report_id}' not found.")
    return md
