<div align="center">
  <img src="docs/assets/logo.png" alt="CyberSahayak Logo" width="88" height="88" />
  <h1>CyberSahayak</h1>
  <p><strong>AI-Powered Citizen Cyber Defense, Scam Intelligence, and 1930 Complaint Platform</strong></p>

  <p>
    <a href="https://3.111.52.242.sslip.io"><img src="https://img.shields.io/badge/Live%20Demo-Online-10b981?style=flat" alt="Live Demo" /></a>
    <img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=flat" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Frontend-React%2019-61DAFB?style=flat" alt="React 19" />
    <img src="https://img.shields.io/badge/Database-PostgreSQL%2015-336791?style=flat" alt="PostgreSQL 15" />
    <img src="https://img.shields.io/badge/AI%20%26%20Voice-Sarvam%20AI-6366f1?style=flat" alt="Sarvam AI" />
    <img src="https://img.shields.io/badge/Deploy-Docker%20Compose-2496ED?style=flat" alt="Docker Compose" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat" alt="MIT License" /></a>
  </p>
  <p>
    <strong>Live Deployment:</strong> <a href="https://3.111.52.242.sslip.io">https://3.111.52.242.sslip.io</a>
  </p>
</div>

---

## Overview

CyberSahayak is a bilingual (English and Hindi) citizen cybersecurity platform built for everyday internet users in India. It brings together link, message, and UPI scam detection, static file and Android APK inspection, a conversational AI assistant with natural Indian voice playback, an interactive scam awareness game, and an AI-assisted **1930 Cyber Crime Complaint** generator that outputs authentic, submission-ready A4 police complaint PDFs.

## Live Deployment

| Item | Details |
| :--- | :--- |
| **Live Web App** | [https://3.111.52.242.sslip.io](https://3.111.52.242.sslip.io) |
| **Hosting** | AWS EC2 (`ap-south-1` Mumbai, Ubuntu 24.04 LTS) |
| **Runtime** | Docker Compose (React/Nginx frontend, FastAPI backend, PostgreSQL 15) |
| **TLS / HTTPS** | Caddy reverse proxy with automatic Let's Encrypt SSL (enables browser voice input) |
| **Access** | Sign up at `/register` (15+ character password enforced; no hardcoded default credentials) |

---

## Table of Contents

- [Visual Showcase](#visual-showcase)
- [Core Capabilities](#core-capabilities)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [API Reference](#api-reference)
- [Quick Start](#quick-start)
- [License](#license)

---

## Visual Showcase

### Landing Experience

| Desktop | Mobile |
| :---: | :---: |
| ![CyberSahayak Desktop Landing](docs/screenshots/landing-desktop.png) | ![CyberSahayak Mobile Landing](docs/screenshots/landing-mobile.png) |

---

### Authentication and Dashboard

| Sign-In Portal | Command Center Dashboard |
| :---: | :---: |
| ![Authentication Login](docs/screenshots/auth-login.png) | ![Dashboard Overview](docs/screenshots/dashboard-overview.png) |

---

### Safety Scanner and Community UPI / Phone Scam Registry (`/scan`)

Checks URLs, SMS/WhatsApp messages, UPI VPAs, and +91 phone numbers with official-domain verification, brand impersonation and typosquatting detection, Punycode checks, Google Safe Browsing, VirusTotal v3, and live community scam reports.

![URL and Message Safety Scanner](docs/screenshots/threat-scanner.png)

![Community UPI and Phone Scam Registry](docs/screenshots/upi-scam-registry.png)

---

### 1930 Cyber Crime Complaints with AI Auto-Fill (`/reports`)

Citizens can describe or dictate what happened in English, Hindi, or Hinglish. Sarvam AI extracts structured fields (city/state, scam category, date, formal Statement of Facts, defrauded amount, UPI ID, UTR, bank account, suspect contact) while locking complainant identity to the signed-in user and exporting a zero-branding, single-page A4 police complaint PDF. Filed cases automatically enrich the Community Scam Registry.

![1930 Cyber Crime Complaints](docs/screenshots/security-reports.png)

---

### AI Cyber Assistant with Sarvam Bulbul v3 Voice (`/chat`)

Bilingual English and Hindi guidance powered by `sarvam-105b-conversations`, supporting browser voice input and natural Indian human voices (`Priya` and `Shubh`) synthesized via Sarvam Bulbul v3.

![AI Cyber Assistant](docs/screenshots/ai-assistant.png)

---

### File and Android APK Forensics (`/forensics`)

Static inspection for documents, archives, scripts, and Android `.apk` installers — calculating MD5/SHA-256 hashes, format-aware Shannon entropy, magic-byte mismatch detection, and dangerous Android permissions (`READ_SMS`, `BIND_ACCESSIBILITY_SERVICE`, `REQUEST_INSTALL_PACKAGES`).

![File and APK Forensics](docs/screenshots/file-forensics.png)

---

### Spot the Scam Simulator (`/game`) and Government Alerts (`/advisories`)

| Spot the Scam Simulator | Rotating Government Alerts |
| :---: | :---: |
| ![Spot the Scam Game](docs/screenshots/scam-game.png) | ![Government Security Advisories](docs/screenshots/govt-advisories.png) |

---

### Mobile Navigation

<div align="center">
  <img src="docs/screenshots/mobile-drawer.png" alt="Mobile Navigation Drawer" width="320" />
</div>

---

## Core Capabilities

1. **Precision URL and Phishing Scanner**
   - Official-domain trust verification across 40+ Indian banks, government portals (`.gov.in`, `.nic.in`), and major platforms to eliminate false positives.
   - Detects brand impersonation, leet-speak and 1-edit typosquatting, Punycode (`xn--`), authority `@` spoofing, exact URL shorteners, and community-reported domains alongside Google Safe Browsing and VirusTotal v3.
2. **Community UPI, Phone, and Domain Scam Registry**
   - Crowdsourced lookup and reporting for UPI VPAs, Indian mobile numbers, and phishing domains with per-user anti-spam deduplication, live trending feed, and automatic ingestion from filed 1930 complaints.
3. **AI-Assisted 1930 Police Complaint Generator**
   - Free-text or voice-dictated incident intake (English, Hindi, Hinglish) parsed by Sarvam AI with a deterministic regex fallback so UTRs, UPI IDs, amounts, and account numbers are preserved offline.
   - Generates clean, single-page A4 Indian police complaint PDFs and Markdown letters without third-party branding.
4. **Natural Indian Voice and System-Wide Hindi (i18n)**
   - Sarvam Bulbul v3 neural MP3 speech synthesis (`en-IN` and `hi-IN`, `Priya` / `Shubh` speakers) with session caching and browser fallback.
   - Instant English and Hindi localization across all authenticated pages and navigation.
5. **Static File and Android APK Forensics**
   - Format-aware entropy analysis, magic-byte verification, MD5/SHA-256 hashing, and stdlib `zipfile` inspection of Android `.apk` payloads for OTP-stealing permissions.
6. **Rotating Government Cyber Advisories**
   - Live CERT-In scraping backed by a rotating pool of 12 curated bilingual advisories covering CERT-In, I4C/MHA, RBI/NPCI, and DoT Sanchar Saathi alerts.

---

## System Architecture

```text
                             [ Browser / Mobile Client ]
                 React 19 + Vite + Tailwind CSS + Lucide + Motion
                                          |
                              HTTPS (Caddy / Nginx Proxy)
                          API Rate Limiting + 25 MB Upload Cap
                                          |
                                          v
                                 [ FastAPI Backend ]
                             Python 3.12 + Uvicorn ASGI
                  ________________________|________________________
                 |                        |                        |
                 v                        v                        v
         [ PostgreSQL 15 ]     [ Sarvam AI Platform ]    [ Threat Intelligence ]
          SQLAlchemy ORM        sarvam-105b (Chat /        VirusTotal API v3
      Users, Scans, Reports,      Complaint Extract)     Google Safe Browsing
      Forensics, Scam Registry   Bulbul v3 (Neural TTS)   Brand/Typosquat Engine
```

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 3.4, Lucide React, Motion, jsPDF, html2canvas |
| **Backend** | FastAPI, Python 3.12, Uvicorn, SQLAlchemy 2.0, Pydantic v2, httpx |
| **Database** | PostgreSQL 15 |
| **Authentication** | JWT (access + 7-day refresh rotation), Bcrypt password hashing |
| **AI and Voice** | Sarvam AI (`sarvam-105b-conversations`, `bulbul:v3` TTS), Web Speech API |
| **Infrastructure** | Docker, Docker Compose, Nginx reverse proxy, Caddy automatic HTTPS |

---

## API Reference

| Module | Method | Endpoint | Purpose |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST` | `/api/v1/auth/register` | Register a new user account |
| **Auth** | `POST` | `/api/v1/auth/login` | Issue JWT access and refresh tokens |
| **Auth** | `POST` | `/api/v1/auth/refresh` | Rotate access token |
| **Auth** | `GET` | `/api/v1/auth/me` | Fetch authenticated user profile |
| **Threat** | `POST` | `/api/v1/threat/url` | Multi-engine URL threat scan |
| **Threat** | `POST` | `/api/v1/threat/phishing` | SMS / WhatsApp phishing text analysis |
| **Threat** | `GET` | `/api/v1/threat/history` | User scan history |
| **Scam Registry** | `GET` | `/api/v1/scam-registry/lookup` | Check UPI VPA, phone number, or domain |
| **Scam Registry** | `POST` | `/api/v1/scam-registry/report` | Report a fraudulent UPI ID, phone, or domain |
| **Scam Registry** | `GET` | `/api/v1/scam-registry/trending` | Fetch trending scam indicators |
| **Forensics** | `POST` | `/api/v1/forensics/analyze` | Static file and Android APK inspection |
| **Forensics** | `GET` | `/api/v1/forensics/timeline` | Chronological forensic scan history |
| **AI Chat** | `POST` | `/api/v1/chat` | Bilingual cybersecurity assistant |
| **AI Chat** | `POST` | `/api/v1/chat/tts` | Sarvam Bulbul v3 neural MP3 voice synthesis |
| **1930 Reports** | `POST` | `/api/v1/reports/ai-extract` | AI extraction of 1930 complaint fields |
| **1930 Reports** | `GET` / `POST` | `/api/v1/reports` | List and save 1930 police complaint reports |
| **1930 Reports** | `GET` | `/api/v1/reports/{id}/export/nccrp` | Export complaint in NCCRP Markdown format |
| **Scam Game** | `GET` | `/api/game/scenario` | Fetch curated EN/HI scam training scenario |
| **Scam Game** | `POST` | `/api/game/score` | Submit score and streak |
| **Advisories** | `GET` | `/api/v1/advisories/` | Fetch simplified CERT-In / rotating govt alerts |
| **Health** | `GET` | `/health` | Service liveness check |

---

## Quick Start

### Docker Compose (Recommended)

1. Clone the repository:
   ```bash
   git clone https://github.com/Ambar-07/cybersahayak-.git
   cd cybersahayak-
   ```
2. Create your backend environment file from the template and add your own API keys:
   ```bash
   cp backend/.env.example backend/.env
   ```
3. Build and launch all services:
   ```bash
   docker compose up --build -d
   ```
4. Open the application:
   - Frontend: `http://localhost:5173`
   - API Docs (Swagger): `http://localhost:8000/docs`
   - Health Check: `http://localhost:8000/health`

### Local Development

**Backend**
```bash
cd backend
python -m venv venv
# Windows: .\venv\Scripts\activate | Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```

---

## License

Released under the [MIT License](LICENSE).
