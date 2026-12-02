import base64
import logging
import re
from typing import List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.core.auth import get_current_user
from app.models.orm import UserORM
from app.services.chat_service import chat_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/chat", tags=["Chat"])

_SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech"
_ALLOWED_SPEAKERS = {"priya", "shubh"}


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = []
    language: str = "en"


class ChatResponse(BaseModel):
    reply: str
    source: str


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    language: str = "en"
    speaker: str = "priya"


def _clean_for_speech(text: str, max_chars: int = 2400) -> str:
    clean = re.sub(r"```[\s\S]*?```", " ", text or "")
    clean = re.sub(r"`([^`]+)`", r"\1", clean)
    clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", clean)
    clean = re.sub(r"https?://\S+", "the link", clean)
    clean = re.sub(r"[#*_~>|]+", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    if len(clean) <= max_chars:
        return clean
    clipped = clean[:max_chars]
    last_stop = max(clipped.rfind("."), clipped.rfind("।"), clipped.rfind("!"), clipped.rfind("?"))
    return clipped[: last_stop + 1].strip() if last_stop > max_chars // 2 else clipped.strip()


@router.post("", response_model=ChatResponse)
async def chat_endpoint(payload: ChatRequest):
    """
    Send a message to the CyberSahayak AI Assistant.
    """
    try:
        # Convert history from Pydantic models to dicts
        history_dicts = [{"role": msg.role, "content": msg.content} for msg in payload.history]
        
        response = await chat_service.get_response(payload.message, history=history_dicts, language=payload.language)
        return ChatResponse(
            reply=response.get("reply", ""),
            source=response.get("source", "rules")
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/tts", summary="Synthesize natural Indian English / Hindi speech via Sarvam Bulbul v3")
async def chat_tts(
    payload: TTSRequest,
    current_user: UserORM = Depends(get_current_user),
):
    if not chat_service.api_key or not (chat_service.api_base and "sarvam" in chat_service.api_base.lower()):
        raise HTTPException(status_code=503, detail="Neural TTS provider not configured")

    clean = _clean_for_speech(payload.text)
    if not clean:
        raise HTTPException(status_code=400, detail="No speakable text provided")

    has_devanagari = bool(re.search(r"[\u0900-\u097F]", clean))
    lang_code = "hi-IN" if (has_devanagari or payload.language == "hi") else "en-IN"
    speaker = payload.speaker.lower() if payload.speaker.lower() in _ALLOWED_SPEAKERS else "priya"

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                _SARVAM_TTS_URL,
                json={
                    "text": clean,
                    "target_language_code": lang_code,
                    "speaker": speaker,
                    "model": "bulbul:v3",
                    "pace": 1.0,
                    "output_audio_codec": "mp3",
                },
                headers={"api-subscription-key": chat_service.api_key},
            )
        if resp.status_code != 200:
            logger.warning("Sarvam TTS error %s: %s", resp.status_code, resp.text[:200])
            raise HTTPException(status_code=502, detail="Neural TTS synthesis failed")

        audios = resp.json().get("audios") or []
        if not audios:
            raise HTTPException(status_code=502, detail="Empty audio returned by TTS provider")

        audio_bytes = base64.b64decode(audios[0])
        return Response(content=audio_bytes, media_type="audio/mpeg")
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Sarvam TTS request failed: %s", exc)
        raise HTTPException(status_code=502, detail="Neural TTS unavailable")
