from datetime import datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, desc, func

from ..db import get_db
from .. import models, schemas
from ..auth import get_current_user


router = APIRouter(prefix="/chat", tags=["chat"])


def get_or_create_conversation(db: Session, user_a_id: int, user_b_id: int) -> models.Conversation:
    # Order pair to avoid duplicates (A,B) and (B,A)
    a, b = sorted([user_a_id, user_b_id])
    conv = (
        db.query(models.Conversation)
        .filter(and_(models.Conversation.user_one_id == a, models.Conversation.user_two_id == b))
        .first()
    )
    if conv:
        return conv
    conv = models.Conversation(user_one_id=a, user_two_id=b)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return conv


@router.get("/conversations", response_model=List[schemas.ConversationInbox])
def list_conversations(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    convs = (
        db.query(models.Conversation)
        .filter(or_(models.Conversation.user_one_id == user.id, models.Conversation.user_two_id == user.id))
        .order_by(desc(models.Conversation.created_at))
        .all()
    )
    out: list[schemas.ConversationInbox] = []
    for c in convs:
        other_id = c.user_two_id if c.user_one_id == user.id else c.user_one_id
        other = db.query(models.User).filter(models.User.id == other_id).first()
        last_msg = (
            db.query(models.Message)
            .filter(models.Message.conversation_id == c.id)
            .order_by(desc(models.Message.created_at))
            .first()
        )
        unread = (
            db.query(func.count(models.Message.id))
            .filter(
                models.Message.conversation_id == c.id,
                models.Message.recipient_id == user.id,
                models.Message.read_at.is_(None),
            )
            .scalar()
        ) or 0
        preview = (last_msg.text[:160] + "…") if last_msg and len(last_msg.text) > 160 else (last_msg.text if last_msg else None)
        out.append(
            schemas.ConversationInbox(
                id=c.id,
                user_one_id=c.user_one_id,
                user_two_id=c.user_two_id,
                created_at=c.created_at,
                other_user_id=other_id,
                other_display_name=other.display_name if other else None,
                last_message_preview=preview,
                last_message_at=last_msg.created_at if last_msg else None,
                unread_count=int(unread),
            )
        )
    out.sort(key=lambda row: (row.last_message_at or row.created_at), reverse=True)
    return out


@router.post("/conversations/{conversation_id}/read")
def mark_conversation_read(
    conversation_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    conv = db.query(models.Conversation).filter(models.Conversation.id == conversation_id).first()
    if not conv or (user.id not in [conv.user_one_id, conv.user_two_id]):
        raise HTTPException(status_code=404, detail="Conversation not found")
    now = datetime.utcnow()
    unread_msgs = (
        db.query(models.Message)
        .filter(
            models.Message.conversation_id == conversation_id,
            models.Message.recipient_id == user.id,
            models.Message.read_at.is_(None),
        )
        .all()
    )
    for m in unread_msgs:
        m.read_at = now
    db.commit()
    return {"ok": True, "marked": len(unread_msgs)}


@router.get("/messages/{conversation_id}", response_model=List[schemas.MessagePublic])
def list_messages(conversation_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    conv = db.query(models.Conversation).filter(models.Conversation.id == conversation_id).first()
    if not conv or (user.id not in [conv.user_one_id, conv.user_two_id]):
        raise HTTPException(status_code=404, detail="Conversation not found")
    return (
        db.query(models.Message)
        .filter(models.Message.conversation_id == conversation_id)
        .order_by(models.Message.created_at.asc())
        .limit(200)
        .all()
    )


@router.post("/send", response_model=schemas.MessagePublic)
def send_message(payload: schemas.MessageCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=400, detail="Message text is required")
    if payload.recipient_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot send message to yourself")

    # Ensure conversation exists
    if payload.conversation_id:
        conv = db.query(models.Conversation).filter(models.Conversation.id == payload.conversation_id).first()
        if not conv or (user.id not in [conv.user_one_id, conv.user_two_id]):
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        conv = get_or_create_conversation(db, user.id, payload.recipient_id)

    msg = models.Message(
        conversation_id=conv.id,
        sender_id=user.id,
        recipient_id=payload.recipient_id,
        text=payload.text.strip(),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    # Create notification for recipient
    notif = models.Notification(
        user_id=payload.recipient_id,
        type="message",
        title="Nouveau message",
        message=payload.text[:120],
        icon="💬",
    )
    db.add(notif)
    db.commit()

    return msg


