import smtplib
import logging
from email.message import EmailMessage
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

def _send_email(to_email: str, subject: str, body: str):
    """
    Internal helper to send an email. If SMTP is not configured, it will log the email to the console.
    """
    # Create the email message
    msg = EmailMessage()
    msg.set_content(body)
    msg['Subject'] = subject
    msg['From'] = settings.FROM_EMAIL
    msg['To'] = to_email

    # Check if SMTP is configured
    if not settings.SMTP_SERVER:
        logger.warning(
            f"\n{'='*50}\n"
            f"SMTP server not configured. Email blocked from sending:\n"
            f"To: {to_email}\n"
            f"Subject: {subject}\n"
            f"Body: {body}\n"
            f"{'='*50}"
        )
        return

    # Send the email
    try:
        server = smtplib.SMTP(settings.SMTP_SERVER, settings.SMTP_PORT)
        server.starttls()
        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()
        logger.info(f"Email sent successfully to {to_email}")
    except Exception as e:
        logger.error(f"Failed to send email to {to_email}. Error: {str(e)}")

def send_welcome_email(to_email: str):
    """Sends a welcome confirmation email after account creation."""
    subject = "Welcome to CyberSahayak!"
    body = (
        "Hello,\n\n"
        "Your account on CyberSahayak has been successfully created. "
        "You can now log in and begin using the platform to monitor and respond to cyber threats.\n\n"
        "Stay secure,\n"
        "The CyberSahayak Team"
    )
    _send_email(to_email, subject, body)

def send_password_change_email(to_email: str):
    """Sends an alert email after a password change."""
    subject = "Security Alert: Password Changed"
    body = (
        "Hello,\n\n"
        "This is an automated alert to inform you that your CyberSahayak account password was recently changed. "
        "If you made this change, no further action is required.\n\n"
        "If you did NOT authorize this change, please contact your system administrator immediately.\n\n"
        "Stay secure,\n"
        "The CyberSahayak Team"
    )
    _send_email(to_email, subject, body)

def send_otp_email(to_email: str, otp: str):
    """Sends a forgot password OTP email."""
    subject = "Your Password Reset Code"
    body = (
        "Hello,\n\n"
        "You requested to reset your CyberSahayak password. "
        f"Your 6-digit reset code is: {otp}\n\n"
        "This code will expire in 15 minutes. If you did not request a password reset, you can safely ignore this email.\n\n"
        "Stay secure,\n"
        "The CyberSahayak Team"
    )
    _send_email(to_email, subject, body)
