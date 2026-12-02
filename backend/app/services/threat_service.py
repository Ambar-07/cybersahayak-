"""
CyberSahayak - Threat Detection Service
Multi-engine threat intelligence and heuristic scanning engine:
1. Google Safe Browsing v4 Lookup
2. VirusTotal v3 URL & File Reputation
3. CyberSahayak India-focused Phishing & Scam Heuristics
4. Plain-language summaries and actionable emergency guidance for non-technical users.
"""
from __future__ import annotations

import re
import logging
import base64
import httpx
from urllib.parse import urlparse

from app.core.config import get_settings
from app.models.threat import ThreatLevel

settings = get_settings()
logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Heuristic Knowledge Base & Pattern Dictionaries
# ─────────────────────────────────────────────────────────────────────────────

# Multi-part public suffixes for accurate registrable domain extraction
_MULTI_PART_TLDS = {
    "co.in", "gov.in", "nic.in", "org.in", "net.in", "ac.in", "edu.in", "res.in", "bank.in",
    "co.uk", "org.uk", "gov.uk", "ac.uk", "com.au", "net.au", "org.au", "co.jp", "com.sg",
    "com.br", "co.za", "co.nz", "com.cn", "com.hk", "com.mx", "com.tr",
}

# Tier 1: High-abuse free / disposable TLDs heavily used in automated phishing
_HIGH_RISK_TLDS = {
    ".tk", ".ml", ".ga", ".cf", ".gq",
    ".xyz", ".top", ".click", ".download",
    ".win", ".stream", ".gdn", ".racing",
    ".buzz", ".icu", ".vip", ".cfd", ".sbs",
    ".work", ".loan", ".bid", ".pw", ".men",
}

# Tier 2: Cheap TLDs frequently abused when paired with login/bank/reward keywords
_MODERATE_RISK_TLDS = {
    ".online", ".site", ".live", ".shop", ".club",
    ".info", ".cc", ".link", ".store", ".fun", ".rest",
}

# Exact URL shortener registrable domains (never substring-matched!)
_SHORTENER_DOMAINS = {
    "bit.ly", "tinyurl.com", "t.co", "ow.ly", "is.gd", "cutt.ly",
    "rb.gy", "shorturl.at", "tiny.cc", "rebrand.ly", "v.gd", "bl.ink",
}

# Cloud hosting domains commonly misused for temporary phishing pages
_PHISHING_HOST_SUFFIXES = (
    "ngrok-free.app", "ngrok.io", "glitch.me", "workers.dev",
    "web.app", "firebaseapp.com", "pages.dev", "netlify.app", "vercel.app",
)

# Protected Indian & global brands -> official registrable domains
_BRAND_DOMAINS: dict[str, set[str]] = {
    # Indian Banks & Payments
    "sbi": {"sbi.co.in", "onlinesbi.sbi", "sbi.bank.in", "sbicard.com", "yonobusiness.sbi"},
    "onlinesbi": {"onlinesbi.sbi", "sbi.co.in"},
    "yono": {"sbi.co.in", "onlinesbi.sbi", "yonobusiness.sbi"},
    "hdfc": {"hdfcbank.com", "hdfc.com", "hdfcsec.com", "hdfclife.com", "hdfcergo.com"},
    "hdfcbank": {"hdfcbank.com"},
    "icici": {"icicibank.com", "icicidirect.com", "icicilombard.com", "iciciprulife.com"},
    "icicibank": {"icicibank.com"},
    "axisbank": {"axisbank.com", "axisdirect.in"},
    "pnb": {"pnbindia.in", "netpnb.com"},
    "kotak": {"kotak.com", "kotaksecurities.com"},
    "canarabank": {"canarabank.com"},
    "bankofbaroda": {"bankofbaroda.in", "bobibanking.com"},
    "paytm": {"paytm.com", "paytmbank.com"},
    "phonepe": {"phonepe.com"},
    "gpay": {"google.com"},
    "googlepay": {"google.com"},
    "bhimupi": {"bhimupi.org.in", "npci.org.in"},
    "npci": {"npci.org.in"},
    "rbi": {"rbi.org.in"},
    "paypal": {"paypal.com", "paypal.me"},
    # Indian Government & Citizen Services
    "uidai": {"uidai.gov.in"},
    "aadhaar": {"uidai.gov.in"},
    "aadhar": {"uidai.gov.in"},
    "incometax": {"incometax.gov.in", "incometaxindia.gov.in"},
    "irctc": {"irctc.co.in", "irctc.com"},
    "indiapost": {"indiapost.gov.in"},
    "epfo": {"epfindia.gov.in"},
    "parivahan": {"parivahan.gov.in"},
    "echallan": {"parivahan.gov.in"},
    "pmkisan": {"pmkisan.gov.in"},
    "ayushman": {"pmjay.gov.in", "nha.gov.in"},
    "cybercrime": {"cybercrime.gov.in"},
    "sancharsaathi": {"sancharsaathi.gov.in"},
    "digilocker": {"digilocker.gov.in"},
    "passportindia": {"passportindia.gov.in"},
    # Major Tech, Telecom & E-commerce
    "google": {"google.com", "google.co.in", "googleapis.com", "gstatic.com", "youtube.com", "youtu.be", "gmail.com", "android.com"},
    "gmail": {"gmail.com", "google.com"},
    "youtube": {"youtube.com", "youtu.be"},
    "amazon": {"amazon.in", "amazon.com", "amzn.in", "amzn.to", "amazonaws.com"},
    "flipkart": {"flipkart.com"},
    "whatsapp": {"whatsapp.com", "wa.me"},
    "instagram": {"instagram.com"},
    "facebook": {"facebook.com", "fb.com", "meta.com"},
    "netflix": {"netflix.com"},
    "apple": {"apple.com", "icloud.com"},
    "icloud": {"icloud.com", "apple.com"},
    "microsoft": {"microsoft.com", "live.com", "outlook.com", "office.com", "azure.com", "github.com"},
    "airtel": {"airtel.in", "airtel.com"},
    "jio": {"jio.com"},
    "bsnl": {"bsnl.co.in"},
}

# Short brands (<=3 chars) require exact token boundary match to prevent false positives
_SHORT_BRANDS = {"sbi", "pnb", "rbi", "jio"}

# Additional well-known legitimate domains (prevents false positives on popular sites)
_TRUSTED_DOMAINS: set[str] = {
    "wikipedia.org", "wikimedia.org", "linkedin.com", "x.com", "twitter.com",
    "medium.com", "reddit.com", "stackoverflow.com", "github.com", "gitlab.com",
    "cloudflare.com", "zoom.us", "dropbox.com", "notion.so", "canva.com",
    "pinterest.com", "snapchat.com", "spotify.com", "adobe.com", "openai.com",
    "anthropic.com", "chatgpt.com", "claude.ai", "zomato.com", "swiggy.com",
    "myntra.com", "meesho.com", "nykaa.com", "makemytrip.com", "bookmyshow.com",
    "zerodha.com", "groww.in", "cred.club", "razorpay.com", "hotstar.com",
    "jiocinema.com", "ndtv.com", "thehindu.com", "indianexpress.com", "bbc.com",
    "cert-in.org.in", "threads.net", "walmart.com", "ebay.com", "quora.com",
}
for _doms in _BRAND_DOMAINS.values():
    _TRUSTED_DOMAINS.update(_doms)

# Official brand roots (SLDs >= 5 chars) used for typosquatting / lookalike checks
_TYPOSQUAT_ROOTS: dict[str, set[str]] = {
    "google": _BRAND_DOMAINS["google"],
    "youtube": _BRAND_DOMAINS["youtube"],
    "amazon": _BRAND_DOMAINS["amazon"],
    "flipkart": _BRAND_DOMAINS["flipkart"],
    "whatsapp": _BRAND_DOMAINS["whatsapp"],
    "instagram": _BRAND_DOMAINS["instagram"],
    "facebook": _BRAND_DOMAINS["facebook"],
    "netflix": _BRAND_DOMAINS["netflix"],
    "paypal": _BRAND_DOMAINS["paypal"],
    "apple": _BRAND_DOMAINS["apple"],
    "microsoft": _BRAND_DOMAINS["microsoft"],
    "paytm": _BRAND_DOMAINS["paytm"],
    "phonepe": _BRAND_DOMAINS["phonepe"],
    "hdfcbank": _BRAND_DOMAINS["hdfcbank"],
    "icicibank": _BRAND_DOMAINS["icicibank"],
    "axisbank": _BRAND_DOMAINS["axisbank"],
    "onlinesbi": _BRAND_DOMAINS["onlinesbi"],
    "airtel": _BRAND_DOMAINS["airtel"],
    "incometax": _BRAND_DOMAINS["incometax"],
    "indiapost": _BRAND_DOMAINS["indiapost"],
    "irctc": _BRAND_DOMAINS["irctc"],
    "uidai": _BRAND_DOMAINS["uidai"],
}

# Phishing / scam intent keywords checked on UNTRUSTED domains only
_PHISHING_HOST_KEYWORDS = {
    "kyc", "verify", "verification", "login", "signin", "netbanking", "secure",
    "update", "account", "suspend", "blocked", "unblock", "refund", "cashback",
    "reward", "rewards", "prize", "lottery", "gift", "claim", "bonus", "offer",
    "free", "recharge", "bill", "electricity", "bijli", "challan", "parcel",
    "delivery", "track", "otp", "upi", "pin", "pan", "aadhaar", "aadhar",
    "helpdesk", "support", "customercare", "banking", "wallet", "loan", "ekyc",
}

_DANGEROUS_DOWNLOAD_EXT_RE = re.compile(r"\.(exe|apk|bat|vbs|ps1|msi|scr|cmd|jar)(?:$|[?#])", re.IGNORECASE)
_IP_HOST_RE = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")


def _extract_registrable_domain(hostname: str) -> str:
    host = (hostname or "").lower().strip().rstrip(".")
    parts = [p for p in host.split(".") if p]
    if len(parts) <= 2:
        return host
    last_two = ".".join(parts[-2:])
    if last_two in _MULTI_PART_TLDS and len(parts) >= 3:
        return ".".join(parts[-3:])
    return last_two


def _is_official_trusted_domain(reg_domain: str) -> bool:
    if not reg_domain:
        return False
    if reg_domain in _TRUSTED_DOMAINS:
        return True
    return reg_domain.endswith((".gov.in", ".nic.in", ".ac.in", ".edu.in", ".gov", ".edu"))


def _deobfuscate_leet(label: str) -> str:
    s = label.lower()
    s = s.replace("rn", "m").replace("vv", "w")
    return s.translate(str.maketrans({"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a"}))


def _levenshtein(a: str, b: str) -> int:
    if abs(len(a) - len(b)) > 2:
        return 3
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        curr = [i]
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


def _detect_brand_or_typosquat(hostname: str, reg_domain: str) -> tuple[str | None, str | None]:
    """
    Returns (flag_message, category) if hostname impersonates or typosquats a protected brand
    while NOT belonging to that brand's official domains.
    """
    labels = [p for p in hostname.split(".") if p and p != "www"]
    tokens: list[str] = []
    for lbl in labels:
        tokens.extend(t for t in re.split(r"[-_]", lbl) if t)
    compact_host = re.sub(r"[^a-z0-9]", "", hostname.rsplit(".", 1)[0])
    sld = reg_domain.split(".")[0] if reg_domain else ""

    # 1. Direct brand impersonation in hostname (subdomain or domain)
    for brand, official_domains in _BRAND_DOMAINS.items():
        if reg_domain in official_domains:
            continue
        matched = False
        if brand in _SHORT_BRANDS:
            # Whole token match (e.g. sbi-kyc.com, sbi.verify.in, my-pnb-login.com)
            if brand in tokens:
                matched = True
            elif any(t.startswith(brand) and t[len(brand):] in {"yono", "kyc", "bank", "online", "login", "care", "pay", "card", "app", "net", "verify", "update"} for t in tokens):
                matched = True
        else:
            if brand in tokens or brand in compact_host:
                matched = True

        if matched:
            cat = "Fake Government Portal" if any(d.endswith(".gov.in") for d in official_domains) else "Brand / Banking Phishing Impersonation"
            return (
                f"Impersonates '{brand.upper()}' on unofficial domain '{reg_domain}' (official: {', '.join(sorted(official_domains)[:2])})",
                cat,
            )

    # 2. Leet-speak & 1-edit typosquatting on SLD (e.g. g00gle.com, paypa1.com, arnazon.in, flipkrt.com, whatsap.com)
    sld_clean = re.sub(r"[^a-z0-9]", "", sld)
    sld_leet = _deobfuscate_leet(sld_clean)
    sld_candidates = {sld_clean, sld_leet, sld_leet.replace("l", "i")}

    for root, official_domains in _TYPOSQUAT_ROOTS.items():
        if reg_domain in official_domains:
            continue
        for cand in sld_candidates:
            if not cand or len(cand) < 4:
                continue
            if cand == root or (len(root) >= 5 and _levenshtein(cand, root) == 1):
                return (
                    f"Lookalike / typosquatted domain '{reg_domain}' mimics official brand '{root}'",
                    "Typosquatting / Lookalike Phishing",
                )

    return None, None

# Indian Scams & Phishing Text Indicators (SMS, WhatsApp, Email)
_PHISHING_PATTERNS: list[tuple[str, float, str, str]] = [
    # (Regex, Weight, Display Indicator, Scam Category)
    # ── 1. Electricity / Utility Bill Disconnection ──────────────────
    (r"\b(electricity|bijli|power)\s+(bill|connection|officer|cut|disconnect)",
     0.45, "Urgent electricity/power disconnection warning", "Electricity Bill Scam"),
    (r"\b(connection\s+will\s+be\s+disconnected|call\s+electricity\s+officer)\b",
     0.45, "Threat of immediate utility cutoff demanding call", "Electricity Bill Scam"),

    # ── 2. Bank KYC / Account Deactivation ───────────────────────────
    (r"\b(sbi|hdfc|icici|pnb|axis|canara|bank\s+of\s+baroda|union\s+bank|paytm)\b",
     0.20, "Bank or financial institution name referenced", "Banking Phishing"),
    (r"\b(pan\s+card|kyc|aadhaar)\s+(update|verify|expired|suspended|pending|blocked)\b",
     0.45, "Account/KYC suspension threat requiring urgent update", "Banking Phishing"),
    (r"\b(account\s+will\s+be\s+(blocked|deactivated|frozen|suspended))\b",
     0.40, "Account suspension coercion trigger", "Banking Phishing"),
    (r"\b(net\s*banking|credit\s+card\s+points?|debit\s+card\s+expiry)\b",
     0.25, "Bank card / net banking credential prompt", "Banking Phishing"),

    # ── 3. Lottery / KBC / Prize Scams ───────────────────────────────
    (r"\b(kbc|kaun\s+banega\s+crorepati|lottery|lucky\s+draw|winner)\b",
     0.45, "KBC / Fake lottery winner announcement", "Lottery / Prize Scam"),
    (r"\b(25\s*lakh|50\s*lakh|1\s*crore|cash\s+prize|scratch\s+card)\b",
     0.40, "Unrealistic high-value cash claim", "Lottery / Prize Scam"),

    # ── 4. Part-Time Work / YouTube Task / Telegram Fraud ────────────
    (r"\b(part[- ]time\s+job|work\s+from\s+home|daily\s+income|youtube\s+like|task\s+job)\b",
     0.40, "Part-time online task / Telegram job solicitation", "Job / Task Scam"),
    (r"\b(earn\s+(₹|rs\.?)\s*[0-9]{3,5}\s+per\s+day|earning\s+guarantee)\b",
     0.35, "Guaranteed daily payment promise", "Job / Task Scam"),

    # ── 5. Malicious APK / App Installation ──────────────────────────
    (r"\b(download|install)\s+.*\.apk\b",
     0.50, "Direct prompt to install third-party Android APK file", "Malicious App / APK"),
    (r"\b(echallan|pmkisan|loan\s*app|vahan)\.apk\b",
     0.55, "Government / Utility disguised APK file name", "Malicious App / APK"),

    # ── 6. Digital Arrest / Fake Police / Extortion ──────────────────
    (r"\b(digital\s+arrest|cbi|customs|illegal\s+parcel|narcotics|police\s+case)\b",
     0.50, "Impersonation of law enforcement / Digital arrest threat", "Extortion Scam"),

    # ── 7. Credential / Sensitive Information Harvest ────────────────
    (r"\b(otp|one[- ]time\s+password|share\s+otp|send\s+pin|upi\s+pin)\b",
     0.40, "OTP or UPI PIN solicitation (Official entities NEVER ask for OTP)", "Credential Theft"),
    (r"\b(click\s+here|tap\s+here|click\s+on\s+link|open\s+link)\b",
     0.15, "Generic call-to-action urging to click link", "Generic Urgency"),
    (r"\b(urgent|immediately|within\s+24\s+hours|tonight\s+at\s+9:30)\b",
     0.25, "High-pressure urgency keyword", "Generic Urgency"),
]

# Known malicious hashes for demo purposes
_KNOWN_MALICIOUS_HASHES: dict[str, dict] = {
    "44d88612fea8a8f36de82e1278abb02f": {
        "family": "EICAR-Test-File",
        "category": "Antivirus Signature Test",
        "details": "Standard EICAR antivirus test file signature — safe test vector.",
    },
    "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f": {
        "family": "EICAR-SHA256",
        "category": "Antivirus Signature Test",
        "details": "EICAR SHA-256 test signature.",
    },
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855": {
        "family": None,
        "category": "Clean Hash",
        "details": "Empty file zero-byte hash — not malicious.",
    },
    "84c82835a5d21bbcf75a61706d8ab549": {
        "family": "WannaCry-Ransomware-Sample",
        "category": "Ransomware",
        "details": "WannaCryptor ransomware dropper signature.",
    }
}


# ─────────────────────────────────────────────────────────────────────────────
# External Threat Intelligence Connectors
# ─────────────────────────────────────────────────────────────────────────────

async def _check_google_safe_browsing(url: str) -> dict:
    """
    Query Google Safe Browsing API v4.
    Returns: {"flagged": bool, "status": str, "threat_type": str | None}
    """
    api_key = settings.GOOGLE_SAFE_BROWSING_API_KEY
    if not api_key:
        return {
            "flagged": False,
            "status": "Not configured (skipped)",
            "threat_type": None
        }

    endpoint = f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={api_key}"
    payload = {
        "client": {
            "clientId": "cybersahayak-assistant",
            "clientVersion": "1.0.0"
        },
        "threatInfo": {
            "threatTypes": [
                "MALWARE",
                "SOCIAL_ENGINEERING",
                "UNWANTED_SOFTWARE",
                "POTENTIALLY_HARMFUL_APPLICATION"
            ],
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": [{"url": url}]
        }
    }

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.post(endpoint, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                matches = data.get("matches", [])
                if matches:
                    threat_type = matches[0].get("threatType", "MALICIOUS")
                    return {
                        "flagged": True,
                        "status": f"Flagged as {threat_type}",
                        "threat_type": threat_type
                    }
                return {
                    "flagged": False,
                    "status": "Clean (No known threats)",
                    "threat_type": None
                }
            return {
                "flagged": False,
                "status": f"HTTP {resp.status_code}",
                "threat_type": None
            }
    except Exception as exc:
        logger.warning("Google Safe Browsing lookup failed: %s", exc)
        return {
            "flagged": False,
            "status": "Unavailable (offline fallback)",
            "threat_type": None
        }


async def _check_virustotal_url(url: str) -> dict:
    """
    Query VirusTotal v3 API for URL reputation.
    Returns: {"flagged": bool, "status": str, "malicious_count": int, "suspicious_count": int}
    """
    api_key = settings.VIRUSTOTAL_API_KEY
    if not api_key:
        return {
            "flagged": False,
            "status": "Not configured (skipped)",
            "malicious_count": 0,
            "suspicious_count": 0
        }

    try:
        url_id = base64.urlsafe_b64encode(url.encode()).decode().strip("=")
        headers = {"x-apikey": api_key}
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"https://www.virustotal.com/api/v3/urls/{url_id}",
                headers=headers
            )
            if resp.status_code == 200:
                data = resp.json().get("data", {}).get("attributes", {})
                stats = data.get("last_analysis_stats", {})
                malicious = stats.get("malicious", 0)
                suspicious = stats.get("suspicious", 0)
                total = sum(stats.values()) if stats else 0
                if malicious > 0 or suspicious > 0:
                    return {
                        "flagged": True,
                        "status": f"Flagged by {malicious} security vendors ({suspicious} suspicious) out of {total}",
                        "malicious_count": malicious,
                        "suspicious_count": suspicious,
                        "total_count": total
                    }
                return {
                    "flagged": False,
                    "status": f"Clean (0/{total} vendors flagged)",
                    "malicious_count": 0,
                    "suspicious_count": 0
                }
            elif resp.status_code == 404:
                return {
                    "flagged": False,
                    "status": "Unseen by VirusTotal (evaluated by heuristics)",
                    "malicious_count": 0,
                    "suspicious_count": 0
                }
            return {
                "flagged": False,
                "status": f"HTTP {resp.status_code}",
                "malicious_count": 0,
                "suspicious_count": 0
            }
    except Exception as exc:
        logger.warning("VirusTotal lookup failed: %s", exc)
        return {
            "flagged": False,
            "status": "Unavailable (offline fallback)",
            "malicious_count": 0,
            "suspicious_count": 0
        }


# ─────────────────────────────────────────────────────────────────────────────
# Plain-English Summary & Actionable Recommendations Generator
# ─────────────────────────────────────────────────────────────────────────────

def _generate_nontechnical_guidance(verdict: ThreatLevel, category: str, flags: list[str]) -> tuple[str, list[str]]:
    """
    Produces concise, plain-language summary and action steps.
    """
    if verdict == ThreatLevel.MALICIOUS:
        summary = f"Likely {category.lower()}. Do not open this link, share OTP/UPI PIN, or send money."
        recommendations = [
            "Do not open the link or download any file.",
            "Never share OTP, UPI PIN, or banking passwords.",
            "Call 1930 immediately if money was transferred.",
        ]
    elif verdict == ThreatLevel.SUSPICIOUS:
        summary = f"Unverified target with {category.lower()} signals. Verify independently before proceeding."
        recommendations = [
            "Do not enter login or payment details.",
            "Visit the official website directly instead of clicking forwarded links.",
        ]
    else:
        summary = "No phishing, malware, or scam indicators found."
        recommendations = [
            "Confirm the address bar matches the official site before signing in.",
        ]

    return summary, recommendations


# ─────────────────────────────────────────────────────────────────────────────
# 1. URL Threat Analysis Engine
# ─────────────────────────────────────────────────────────────────────────────

async def analyse_url(url: str, db=None) -> dict:
    """
    Scans a URL through official domain verification, brand/typosquatting detection,
    Community Scam Registry, Google Safe Browsing, VirusTotal, and India-focused heuristics.
    """
    url_cleaned = url.strip()
    logger.info("Analysing URL: %s", url_cleaned)

    indicators: list[str] = []
    score: float = 0.0
    category: str = "Website / URL"

    has_scheme = bool(re.match(r"^https?://", url_cleaned, re.IGNORECASE))
    explicit_http = url_cleaned.lower().startswith("http://")
    normalized_url = url_cleaned if has_scheme else f"https://{url_cleaned}"
    parsed = urlparse(normalized_url)
    hostname = (parsed.hostname or "").lower().strip().rstrip(".")
    reg_domain = _extract_registrable_domain(hostname)
    trusted = _is_official_trusted_domain(reg_domain)

    # ── 1. Universal Critical Checks (even if host looks familiar) ───
    if parsed.username or "@" in (parsed.netloc or ""):
        indicators.append("URL authority contains '@' — classic address-spoofing technique")
        score += 0.65
        category = "URL Spoofing / Phishing"

    if _DANGEROUS_DOWNLOAD_EXT_RE.search(parsed.path or ""):
        indicators.append("Directly links to an executable or Android APK installer")
        score += 0.35 if trusted else 0.60
        category = "Malicious APK / Executable Download"

    # ── 2. Untrusted Domain Heuristics ───────────────────────────────
    if not trusted:
        # Direct IP host
        if _IP_HOST_RE.match(hostname):
            indicators.append("Direct IP address used instead of a registered domain name")
            score += 0.55
            category = "Suspicious IP Host"

        # Punycode / IDN homograph
        if "xn--" in hostname:
            indicators.append("Punycode (IDN) domain detected — often used to mimic trusted domains with lookalike characters")
            score += 0.55
            category = "Homograph / Lookalike Phishing"

        # Brand impersonation or typosquatting
        brand_flag, brand_cat = _detect_brand_or_typosquat(hostname, reg_domain)
        if brand_flag:
            indicators.append(brand_flag)
            score += 0.65
            category = brand_cat or "Brand Phishing Impersonation"

        # Exact URL shortener domain check (never substring-matched!)
        if reg_domain in _SHORTENER_DOMAINS:
            indicators.append(f"Shortened URL ({reg_domain}) hides the true destination website")
            score += 0.30
            if category == "Website / URL":
                category = "Obfuscated / Shortened Link"

        # Free cloud hosting often abused for throwaway phishing pages
        if any(hostname.endswith(sfx) for sfx in _PHISHING_HOST_SUFFIXES):
            indicators.append("Hosted on a free developer cloud domain frequently misused for temporary phishing pages")
            score += 0.30
            if category == "Website / URL":
                category = "Unverified Cloud Landing Page"

        # TLD reputation
        tld_risk = 0.0
        for tld in _HIGH_RISK_TLDS:
            if hostname.endswith(tld):
                indicators.append(f"High-risk disposable/frequently abused domain extension: '{tld}'")
                tld_risk = 0.35
                if category == "Website / URL":
                    category = "Suspicious Domain"
                break
        if tld_risk == 0.0:
            for tld in _MODERATE_RISK_TLDS:
                if hostname.endswith(tld):
                    indicators.append(f"Low-reputation domain extension commonly abused in scams: '{tld}'")
                    tld_risk = 0.20
                    break
        score += tld_risk

        # Phishing / scam intent keywords in untrusted hostname & path
        host_body = hostname.rsplit(".", 1)[0] if "." in hostname else hostname
        host_tokens = [tok for tok in re.split(r"[^a-z0-9]+", host_body) if tok]
        path_tokens = [tok for tok in re.split(r"[^a-z0-9]+", (parsed.path or "").lower()) if tok]
        host_kw_hits = sorted(set(host_tokens) & _PHISHING_HOST_KEYWORDS)
        path_kw_hits = sorted(set(path_tokens) & _PHISHING_HOST_KEYWORDS)

        if len(host_kw_hits) >= 2:
            indicators.append(f"Multiple scam/phishing lure keywords in domain: {', '.join(host_kw_hits[:4])}")
            score += 0.55
            if category == "Website / URL":
                category = "Phishing / Scam Landing Page"
        elif len(host_kw_hits) == 1:
            indicators.append(f"Sensitive lure keyword '{host_kw_hits[0]}' in unverified domain")
            score += 0.35 if (path_kw_hits or tld_risk > 0 or explicit_http) else 0.25
            if category == "Website / URL":
                category = "Suspicious Phishing Link"
        elif len(path_kw_hits) >= 2 and (tld_risk > 0 or explicit_http):
            indicators.append(f"Sensitive account/payment terms in unverified link path: {', '.join(path_kw_hits[:3])}")
            score += 0.30

        # Structural obfuscation
        if hostname.count("-") >= 3:
            indicators.append("Excessive hyphens in domain name (common in disposable phishing sites)")
            score += 0.20

        sub_parts = [p for p in hostname.split(".") if p]
        if len(sub_parts) >= 5:
            indicators.append(f"Unusually deep subdomain chain ({len(sub_parts)} segments) — common disguise tactic")
            score += 0.20

        if explicit_http:
            indicators.append("Unencrypted HTTP connection — data sent on this site can be intercepted")
            score += 0.15

    # ── 3. Community Scam Registry Check ─────────────────────────────
    if db is not None and reg_domain:
        try:
            from app.models.orm import ScamIndicatorORM
            candidates = list({hostname, reg_domain})
            hit = (
                db.query(ScamIndicatorORM)
                .filter(
                    ScamIndicatorORM.indicator_type == "domain",
                    ScamIndicatorORM.normalized_value.in_(candidates),
                )
                .first()
            )
            if hit and hit.report_count >= 1:
                indicators.append(
                    f"Community Scam Registry: Reported {hit.report_count} time(s) as {hit.scam_category}"
                )
                score += 0.65
                category = hit.scam_category or "Community-Reported Scam Domain"
        except Exception as exc:
            logger.warning("Community registry domain check skipped: %s", exc)

    # ── 4. External Threat Intelligence ──────────────────────────────
    engines_status: dict[str, str] = {}

    gsb_result = await _check_google_safe_browsing(normalized_url)
    engines_status["Google Safe Browsing"] = gsb_result["status"]
    if gsb_result["flagged"]:
        indicators.append(f"Google Safe Browsing: Flagged as {gsb_result['threat_type']}")
        score += 0.75
        category = f"Known {gsb_result['threat_type']}"

    vt_result = await _check_virustotal_url(normalized_url)
    engines_status["VirusTotal"] = vt_result["status"]
    if vt_result["flagged"]:
        malicious_cnt = vt_result.get("malicious_count", 0)
        suspicious_cnt = vt_result.get("suspicious_count", 0)

        if trusted:
            # Ignore isolated noisy vendor FPs on verified official domains
            if malicious_cnt >= 5:
                indicators.append(f"VirusTotal: Flagged by {malicious_cnt} security vendors")
                score += 0.75
                category = "Compromised / Malicious URL"
        else:
            if malicious_cnt >= 3:
                indicators.append(f"VirusTotal: Flagged by {malicious_cnt} malicious, {suspicious_cnt} suspicious vendors")
                score += 0.70
                category = "Malicious URL (Security Vendor Flagged)"
            elif malicious_cnt == 2:
                indicators.append(f"VirusTotal: Flagged by {malicious_cnt} malicious vendors")
                score += 0.45
                category = "Suspicious URL (Security Vendor Flagged)"
            elif malicious_cnt == 1:
                indicators.append("VirusTotal: Flagged by 1 security vendor")
                score += 0.20
            elif suspicious_cnt >= 2:
                indicators.append(f"VirusTotal: Marked suspicious by {suspicious_cnt} vendors")
                score += 0.25

    engines_status["CyberSahayak Heuristics"] = (
        f"Verified official domain ({reg_domain})"
        if trusted and not indicators
        else (f"{len(indicators)} red flag(s) identified" if indicators else "No heuristic red flags detected")
    )

    # Compute verdict & normalize score
    score = min(score, 1.0)
    if score >= 0.55:
        verdict = ThreatLevel.MALICIOUS
        is_safe = False
    elif score >= 0.25:
        verdict = ThreatLevel.SUSPICIOUS
        is_safe = False
    else:
        verdict = ThreatLevel.SAFE
        score = 0.0 if not indicators else score
        is_safe = True

    summary, recommendations = _generate_nontechnical_guidance(verdict, category, indicators)
    if verdict == ThreatLevel.SAFE and trusted:
        summary = f"Verified official domain ({reg_domain}). No threats found."
    details = (
        f"Analysis found {len(indicators)} indicator(s). "
        f"Assessed threat risk: {score:.2f}/1.00."
    )

    logger.info("URL analysis completed: url=%s domain=%s trusted=%s verdict=%s (score=%.2f)", url_cleaned, reg_domain, trusted, verdict, score)
    return {
        "url": url_cleaned,
        "is_safe": is_safe,
        "verdict": verdict,
        "category": category,
        "flags": indicators,
        "risk_score": round(score, 4),
        "details": details,
        "summary": summary,
        "threat_engines": engines_status,
        "recommendations": recommendations,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 2. Phishing & Scam Text Analyser (SMS / WhatsApp / Email)
# ─────────────────────────────────────────────────────────────────────────────

def analyse_phishing_text(text: str) -> dict:
    """
    Scans a block of text (SMS, WhatsApp message, email) for social engineering
    and fraud patterns prevalent in India and globally.
    """
    cleaned_text = text.strip()
    logger.info("Analysing text message (length=%d)", len(cleaned_text))

    indicators: list[str] = []
    score: float = 0.0
    detected_categories: list[str] = []

    for pattern, weight, label, category in _PHISHING_PATTERNS:
        if re.search(pattern, cleaned_text, re.IGNORECASE):
            indicators.append(label)
            score += weight
            detected_categories.append(category)

    # Exclamation & urgency manipulation
    exclamation_count = cleaned_text.count("!")
    if exclamation_count >= 3:
        indicators.append(f"Excessive urgency symbols ({exclamation_count} exclamation marks)")
        score += 0.15

    # Check for embedded links in message
    urls_found = re.findall(r"https?://\S+|www\.\S+", cleaned_text)
    if urls_found:
        indicators.append(f"Contains {len(urls_found)} embedded web link(s) to click")
        score += 0.20

    # Phone numbers present in scam text
    phone_numbers = re.findall(r"(?:\+91|91)?\s?[6-9]\d{9}", cleaned_text)
    if phone_numbers and any("call" in ind.lower() or "officer" in ind.lower() for ind in indicators):
        indicators.append(f"Includes direct contact number ({phone_numbers[0]}) for fake helpline")
        score += 0.20

    # Primary scam category
    if detected_categories:
        primary_category = max(set(detected_categories), key=detected_categories.count)
    else:
        primary_category = "General Communication"

    # Score to Verdict
    score = min(score, 1.0)
    if score >= 0.50:
        verdict = ThreatLevel.MALICIOUS
    elif score >= 0.25:
        verdict = ThreatLevel.SUSPICIOUS
    else:
        verdict = ThreatLevel.SAFE
        score = 0.0 if not indicators else score

    summary, recommendations = _generate_nontechnical_guidance(verdict, primary_category, indicators)
    details = (
        f"CyberSahayak analyzed message patterns and found {len(indicators)} indicator(s). "
        f"Calculated risk: {score:.2f}/1.00."
    )

    engines_status = {
        "Scam Pattern Engine": f"{len(indicators)} fraud markers detected" if indicators else "Clean pattern",
        "Language & Urgency Filter": "Urgency & high-pressure triggers identified" if score >= 0.25 else "Normal tone",
        "Indian Fraud Signatures": primary_category if detected_categories else "No signature matched"
    }

    logger.info("Phishing text analysis complete: verdict=%s (score=%.2f)", verdict, score)
    return {
        "threat_level": verdict,
        "verdict": verdict,
        "category": primary_category,
        "indicators": indicators,
        "score": round(score, 4),
        "details": details,
        "summary": summary,
        "threat_engines": engines_status,
        "recommendations": recommendations,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 3. File Hash Analyser
# ─────────────────────────────────────────────────────────────────────────────

async def analyse_file_hash(hash_value: str, hash_type: str) -> dict:
    """
    Checks file hash against known signatures and VirusTotal.
    """
    cleaned_hash = hash_value.strip().lower()
    logger.info("Analysing %s hash: %s", hash_type, cleaned_hash)

    entry = _KNOWN_MALICIOUS_HASHES.get(cleaned_hash)
    engines_status: dict[str, str] = {}

    if entry is None:
        known_malware = False
        family = None
        category = "Unknown File Hash"

        # Check VirusTotal
        vt_key = settings.VIRUSTOTAL_API_KEY
        if vt_key:
            try:
                headers = {"x-apikey": vt_key}
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.get(
                        f"https://www.virustotal.com/api/v3/files/{cleaned_hash}",
                        headers=headers
                    )
                    if resp.status_code == 200:
                        stats = resp.json().get("data", {}).get("attributes", {}).get("last_analysis_stats", {})
                        malicious = stats.get("malicious", 0)
                        if malicious > 0:
                            verdict = ThreatLevel.MALICIOUS
                            known_malware = True
                            family = f"VirusTotal Flagged ({malicious} engines)"
                            category = "Malicious File"
                            engines_status["VirusTotal"] = f"Flagged by {malicious} antivirus engines"
                        else:
                            verdict = ThreatLevel.SAFE
                            category = "Verified Clean File"
                            engines_status["VirusTotal"] = "Clean across all security engines"
                    elif resp.status_code == 404:
                        verdict = ThreatLevel.UNKNOWN
                        engines_status["VirusTotal"] = "No record found (file has not been scanned yet)"
                    else:
                        verdict = ThreatLevel.UNKNOWN
                        engines_status["VirusTotal"] = f"API response HTTP {resp.status_code}"
            except Exception as e:
                verdict = ThreatLevel.UNKNOWN
                engines_status["VirusTotal"] = f"Lookup error: {e}"
        else:
            verdict = ThreatLevel.UNKNOWN
            engines_status["VirusTotal"] = "Not configured (skipped)"

        summary, recommendations = _generate_nontechnical_guidance(
            ThreatLevel.SUSPICIOUS if verdict == ThreatLevel.UNKNOWN else verdict,
            category,
            []
        )

        return {
            "hash_value": cleaned_hash,
            "hash_type": hash_type,
            "threat_level": verdict,
            "verdict": verdict,
            "known_malware": known_malware,
            "family": family,
            "details": f"File hash lookup completed for {hash_type.upper()}.",
            "summary": summary,
            "threat_engines": engines_status,
            "recommendations": recommendations,
        }

    # Known signature matched in local database
    is_malicious = entry["family"] is not None and "EICAR" not in (entry["family"] or "")
    verdict = ThreatLevel.MALICIOUS if is_malicious else ThreatLevel.SUSPICIOUS
    category = entry.get("category", "Malware Signature")
    engines_status["CyberSahayak Signature DB"] = f"Match found: {entry.get('family')}"

    summary, recommendations = _generate_nontechnical_guidance(verdict, category, [entry.get("details", "")])

    return {
        "hash_value": cleaned_hash,
        "hash_type": hash_type,
        "threat_level": verdict,
        "verdict": verdict,
        "known_malware": True,
        "family": entry.get("family"),
        "details": entry.get("details", ""),
        "summary": summary,
        "threat_engines": engines_status,
        "recommendations": recommendations,
    }
