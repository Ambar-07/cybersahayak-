from datetime import timedelta, datetime, timezone
import random
import string
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.config import get_settings
from app.core.auth import verify_password, create_access_token, create_refresh_token, get_password_hash, get_current_user
from app.services.email_service import send_welcome_email, send_password_change_email, send_otp_email
from app.models.orm import UserORM
from pydantic import BaseModel, Field
from jose import JWTError, jwt

class RefreshTokenRequest(BaseModel):
    refresh_token: str

class RegisterRequest(BaseModel):
    username: str
    password: str = Field(..., min_length=15, max_length=64)

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=15, max_length=64)

class ForgotPasswordRequest(BaseModel):
    username: str

class ResetPasswordRequest(BaseModel):
    username: str
    otp: str
    new_password: str = Field(..., min_length=15, max_length=64)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])
settings = get_settings()

@router.post("/register")
def register(request: RegisterRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    existing_user = db.query(UserORM).filter(UserORM.username == request.username).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    
    new_user = UserORM(
        username=request.username,
        hashed_password=get_password_hash(request.password)
    )
    db.add(new_user)
    db.commit()
    
    # Check if username is an email (simple check)
    if "@" in request.username:
        background_tasks.add_task(send_welcome_email, request.username)
    
    return {"message": "Account created successfully"}

@router.post("/login")
def login(
    db: Session = Depends(get_db),
    form_data: OAuth2PasswordRequestForm = Depends()
):
    user = db.query(UserORM).filter(UserORM.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    refresh_token = create_refresh_token(data={"sub": user.username})
    
    return {
        "access_token": access_token, 
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }

@router.post("/refresh")
def refresh_token(request: RefreshTokenRequest, db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(request.refresh_token, settings.JWT_SECRET, algorithms=[settings.ALGORITHM])
        username: str = payload.get("sub")
        token_type: str = payload.get("type")
        if username is None or token_type != "refresh":
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(UserORM).filter(UserORM.username == username).first()
    if user is None:
        raise credentials_exception

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer"
    }

@router.get("/me")
def get_me(current_user: UserORM = Depends(get_current_user)):
    is_email = "@" in current_user.username
    name = (
        current_user.username.split("@")[0].replace(".", " ").replace("_", " ").title()
        if is_email else current_user.username
    )
    return {
        "id": current_user.id,
        "username": current_user.username,
        "name": name,
        "email": current_user.username if is_email else "",
    }

@router.put("/password")
def change_password(
    request: ChangePasswordRequest, 
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db), 
    current_user: UserORM = Depends(get_current_user)
):
    if not verify_password(request.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password"
        )
    
    current_user.hashed_password = get_password_hash(request.new_password)
    db.commit()
    
    if "@" in current_user.username:
        background_tasks.add_task(send_password_change_email, current_user.username)
    
    return {"message": "Password updated successfully"}

@router.post("/forgot-password")
def forgot_password(request: ForgotPasswordRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    user = db.query(UserORM).filter(UserORM.username == request.username).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    
    # Generate 6 digit OTP
    otp = ''.join(random.choices(string.digits, k=6))
    
    user.reset_otp = otp
    user.reset_otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    db.commit()
    
    if "@" in user.username:
        background_tasks.add_task(send_otp_email, user.username, otp)
        
    return {"message": "If that account exists, a reset code has been sent."}

@router.post("/reset-password")
def reset_password(request: ResetPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(UserORM).filter(UserORM.username == request.username).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid request")
        
    if not user.reset_otp or user.reset_otp != request.otp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset code")
        
    if not user.reset_otp_expires_at or datetime.now(timezone.utc) > user.reset_otp_expires_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset code has expired")
        
    user.hashed_password = get_password_hash(request.new_password)
    user.reset_otp = None
    user.reset_otp_expires_at = None
    db.commit()
    
    return {"message": "Password has been successfully reset."}
