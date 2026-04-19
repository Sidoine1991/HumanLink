from datetime import datetime, timedelta
from typing import Optional, List
from pydantic import BaseModel, Field, EmailStr


# Auth
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    user_id: int


class UserBase(BaseModel):
    email: EmailStr
    display_name: Optional[str] = None
    bio: Optional[str] = None


class UserCreate(UserBase):
    password: str = Field(min_length=6, max_length=72, description="Password must be between 6 and 72 characters")


class UserPublic(UserBase):
    id: int
    email_verified: bool = False

    class Config:
        from_attributes = True


class UserUpdate(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=255)
    bio: Optional[str] = Field(default=None, max_length=1000)


class EmailVerification(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6, description="6-digit verification code")


class VerifyEmailResponse(BaseModel):
    verified: bool
    message: str


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class ResendVerificationResponse(BaseModel):
    sent: bool
    message: str


class MoodCreate(BaseModel):
    text: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class MoodPublic(BaseModel):
    id: int
    user_id: int
    text: Optional[str]
    mood_label: str
    mood_score: float
    lat: Optional[float]
    lng: Optional[float]
    created_at: datetime

    class Config:
        from_attributes = True


class MatchSuggestion(BaseModel):
    user_id: int
    distance_m: Optional[float]
    mood_label: str
    display_name: Optional[str]
    lat: Optional[float] = None
    lng: Optional[float] = None


class PlaceSuggestion(BaseModel):
    name: str
    lat: float
    lng: float
    type: str
    distance_m: Optional[float] = None


class FeedbackCreate(BaseModel):
    mood_event_id: Optional[int] = None
    sentiment: str
    note: Optional[str] = None


class FeedbackPublic(BaseModel):
    id: int
    user_id: int
    sentiment: str
    note: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class ConversationPublic(BaseModel):
    id: int
    user_one_id: int
    user_two_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class ConversationInbox(BaseModel):
    """Liste messagerie : interlocuteur + dernier message + non lus."""

    id: int
    user_one_id: int
    user_two_id: int
    created_at: datetime
    other_user_id: int
    other_display_name: Optional[str] = None
    last_message_preview: Optional[str] = None
    last_message_at: Optional[datetime] = None
    unread_count: int = 0


class MessageCreate(BaseModel):
    conversation_id: Optional[int] = None
    recipient_id: int
    text: str


class MessagePublic(BaseModel):
    id: int
    conversation_id: int
    sender_id: int
    recipient_id: int
    text: str
    created_at: datetime
    read_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class NotificationPublic(BaseModel):
    id: int
    user_id: int
    type: str
    title: str
    message: str
    created_at: datetime
    read_at: Optional[datetime] = None
    icon: Optional[str] = None

    class Config:
        from_attributes = True


class DesignTokenPublic(BaseModel):
    key: str
    value: dict
    updated_at: datetime


# Survival Check Schemas
class SurvivalCheckBase(BaseModel):
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    emergency_contact_email: Optional[str] = None
    check_interval_hours: int = Field(default=48, ge=1, le=168, description="Check interval in hours (1-168)")
    is_active: bool = True


class SurvivalCheckCreate(SurvivalCheckBase):
    pass


class SurvivalCheckUpdate(BaseModel):
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    emergency_contact_email: Optional[str] = None
    check_interval_hours: Optional[int] = Field(default=None, ge=1, le=168)
    is_active: Optional[bool] = None


class SurvivalCheckPublic(SurvivalCheckBase):
    id: int
    user_id: int
    last_check_in: datetime
    missed_checkins: int
    last_alert_sent: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    hours_since_last_checkin: Optional[int] = None
    needs_checkin: Optional[bool] = None

    class Config:
        from_attributes = True


class CheckInResponse(BaseModel):
    success: bool
    message: str
    next_check_due: datetime


class SurvivalStatus(BaseModel):
    is_active: bool
    last_check_in: datetime
    hours_since_last_checkin: int
    next_check_due: datetime
    missed_checkins: int
    emergency_contact_configured: bool


# Carte temps réel (confidentialité : pseudonyme + coordonnées floutées hors famille)
class MapLocationUpdate(BaseModel):
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    accuracy: Optional[float] = Field(default=None, ge=0)


class MapLocationSaved(BaseModel):
    ok: bool
    user_id: int
    updated_at: datetime


class MapPeerPublic(BaseModel):
    user_id: int
    label: str
    lat: float
    lng: float
    mood_label: Optional[str] = None
    distance_m: float
    relation: str  # self | family | proximity


class MapDistressPublic(BaseModel):
    alert_id: int
    user_id: int
    label: str
    severity: str
    status: str
    lat: float
    lng: float
    message: Optional[str] = None


class MapSnapshotResponse(BaseModel):
    center_lat: float
    center_lng: float
    peers: List[MapPeerPublic]
    distress_markers: List[MapDistressPublic]
