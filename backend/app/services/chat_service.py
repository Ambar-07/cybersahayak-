import logging
from app.core.config import get_settings
from openai import AsyncOpenAI
import json
import re

logger = logging.getLogger(__name__)
settings = get_settings()

class ChatService:
    def __init__(self):
        self.api_key = settings.OLLAMA_API_KEY
        self.api_base = settings.OLLAMA_API_BASE
        self.model = settings.OLLAMA_MODEL
        
        # Initialize OpenAI client only if API key or base is set
        if self.api_key or self.api_base:
            headers = None
            # Sarvam AI uses api-subscription-key instead of standard Bearer auth
            if self.api_base and "sarvam" in self.api_base.lower():
                headers = {"api-subscription-key": self.api_key}
                
            self.client = AsyncOpenAI(
                api_key=self.api_key or "ollama",
                base_url=self.api_base,
                default_headers=headers
            )
        else:
            self.client = None

        self.system_prompt = """You are CyberSahayak Assistant, a friendly and helpful cybersecurity teacher for everyday internet users. 
Your goal is to explain cybersecurity concepts simply, using the "Explain It Like I'm 5" approach. Avoid technical jargon like "heuristics", "entropy", or "C2 infrastructure", and instead use clear, easy-to-understand analogies (e.g., "This link is like a thief wearing a disguise").
If a user asks what to do if they've been hacked, provide a simple, panic-free, step-by-step recovery guide. 
Keep your responses empathetic, encouraging, and easy to read using short paragraphs and markdown formatting.
If asked about something unrelated to online safety, politely steer the conversation back to helping them stay secure online."""

    async def get_response(self, user_message: str, history: list = None, language: str = "en") -> dict:
        """
        Main entry point for getting a chat response.
        Attempts to use the LLM API first, falls back to rule-based engine if unavailable or fails.
        """
        history = history or []
        
        # Format history for OpenAI
        messages = [{"role": "system", "content": self.system_prompt}]
        if language == "hi":
            messages[0]["content"] += "\n\nCRITICAL INSTRUCTION: You MUST output your ENTIRE response in Hindi. Use clear, conversational Hindi suitable for a non-technical Indian user. Do not use English script, use Devanagari script."
            
        for msg in history[-5:]: # Keep last 5 messages for context
            messages.append({"role": msg.get("role", "user"), "content": msg.get("content", "")})
            
        messages.append({"role": "user", "content": user_message})

        if self.client:
            try:
                response = await self.client.chat.completions.create(
                    model=self.model,
                    messages=messages,
                    temperature=0.7,
                    max_tokens=1000
                )
                reply = response.choices[0].message.content
                return {"reply": reply, "source": "llm"}
            except Exception as e:
                logger.error(f"LLM API failed: {e}. Falling back to rules engine.")
        
        # Fallback to rule-based engine
        return self._rule_based_fallback(user_message)

    def _rule_based_fallback(self, message: str) -> dict:
        """
        A simple regex and keyword matching engine to handle basic intents when LLM is unavailable.
        """
        msg_lower = message.lower()
        
        # URL detection (mocking url_scan intent)
        if re.search(r'http[s]?://(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+', msg_lower):
            reply = "I noticed you shared a URL. While my AI engine is currently offline for deep analysis, I strongly recommend using our **URL Scan** tool in the sidebar to check this link against VirusTotal and Google Safe Browsing before clicking it."
            return {"reply": reply, "source": "rules"}
            
        if "ransomware" in msg_lower:
            reply = """**Ransomware Detected in Query**\n\nIf you suspect a ransomware infection, immediately take these steps:\n1. **Disconnect** the infected device from the network (unplug ethernet, disable Wi-Fi).\n2. **Do not reboot** the machine, as this can trigger further encryption.\n3. **Isolate** shared drives and cloud sync folders.\n4. **Report** the incident using the 'Incidents' tab to generate a formal IR playbook."""
            return {"reply": reply, "source": "rules"}
            
        if "phish" in msg_lower or "email" in msg_lower or "click" in msg_lower:
            reply = """**Suspected Phishing Incident**\n\nIf you clicked a suspicious link:\n1. **Change your passwords** immediately from a known-safe device.\n2. **Enable MFA/2FA** on your accounts.\n3. **Monitor** your bank accounts for unauthorized transactions.\n4. Run a full antivirus scan on your system."""
            return {"reply": reply, "source": "rules"}
            
        if "hack" in msg_lower or "breach" in msg_lower:
            reply = """**Security Breach Guidance**\n\nPlease remain calm. Start by securing your core accounts (Email, Bank, Identity Provider) from an uncompromised device. If financial loss has occurred, you can use the CyberSahayak **Reports** tab to generate a formal **NCCRP / 1930 Dossier** for law enforcement."""
            return {"reply": reply, "source": "rules"}
            
        reply = "I am the CyberSahayak Assistant. My advanced AI features are currently in offline fallback mode. I can still answer basic questions about ransomware, phishing, and general incident response. How can I help secure your environment today?"
        return {"reply": reply, "source": "rules"}

chat_service = ChatService()
