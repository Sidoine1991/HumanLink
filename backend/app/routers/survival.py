from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from .. import models, schemas
from ..db import get_db
from ..auth import get_current_user
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/survival", tags=["survival"])


@router.post("/setup", response_model=schemas.SurvivalCheckPublic)
async def setup_survival_check(
    survival_data: schemas.SurvivalCheckCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Configure le système de survie pour un utilisateur"""
    try:
        # Vérifier si l'utilisateur a déjà une configuration
        existing = db.query(models.SurvivalCheck).filter(
            models.SurvivalCheck.user_id == current_user.id
        ).first()
        
        if existing:
            # Mettre à jour la configuration existante
            for field, value in survival_data.dict(exclude_unset=True).items():
                setattr(existing, field, value)
            existing.updated_at = datetime.utcnow()
            db.commit()
            db.refresh(existing)
            logger.info(f"Survival check updated for user {current_user.id}")
            return existing
        else:
            # Créer une nouvelle configuration
            survival_check = models.SurvivalCheck(
                user_id=current_user.id,
                **survival_data.dict()
            )
            db.add(survival_check)
            db.commit()
            db.refresh(survival_check)
            logger.info(f"Survival check created for user {current_user.id}")
            return survival_check
            
    except Exception as e:
        logger.error(f"Error setting up survival check for user {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de la configuration du système de survie"
        )


@router.post("/checkin", response_model=schemas.CheckInResponse)
async def check_in(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Enregistre un check-in de l'utilisateur"""
    try:
        # Récupérer ou créer la configuration de survie
        survival_check = db.query(models.SurvivalCheck).filter(
            models.SurvivalCheck.user_id == current_user.id
        ).first()
        
        if not survival_check:
            # Créer une configuration par défaut
            survival_check = models.SurvivalCheck(
                user_id=current_user.id,
                check_interval_hours=48,
                is_active=True
            )
            db.add(survival_check)
        
        # Mettre à jour le dernier check-in
        survival_check.last_check_in = datetime.utcnow()
        survival_check.missed_checkins = 0
        survival_check.updated_at = datetime.utcnow()
        
        db.commit()
        db.refresh(survival_check)
        
        next_check_due = survival_check.last_check_in + timedelta(hours=survival_check.check_interval_hours)
        
        logger.info(f"User {current_user.id} checked in successfully")
        
        return schemas.CheckInResponse(
            success=True,
            message="Check-in enregistré avec succès",
            next_check_due=next_check_due
        )
        
    except Exception as e:
        logger.error(f"Error during check-in for user {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors du check-in"
        )


@router.get("/status", response_model=schemas.SurvivalStatus)
async def get_survival_status(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Récupère le statut du système de survie"""
    try:
        survival_check = db.query(models.SurvivalCheck).filter(
            models.SurvivalCheck.user_id == current_user.id
        ).first()
        
        if not survival_check:
            return schemas.SurvivalStatus(
                is_active=False,
                last_check_in=datetime.utcnow(),
                hours_since_last_checkin=0,
                next_check_due=datetime.utcnow() + timedelta(hours=48),
                missed_checkins=0,
                emergency_contact_configured=False
            )
        
        now = datetime.utcnow()
        hours_since = int((now - survival_check.last_check_in).total_seconds() / 3600)
        next_check_due = survival_check.last_check_in + timedelta(hours=survival_check.check_interval_hours)
        emergency_configured = bool(
            survival_check.emergency_contact_name or 
            survival_check.emergency_contact_phone or 
            survival_check.emergency_contact_email
        )
        
        return schemas.SurvivalStatus(
            is_active=survival_check.is_active,
            last_check_in=survival_check.last_check_in,
            hours_since_last_checkin=hours_since,
            next_check_due=next_check_due,
            missed_checkins=survival_check.missed_checkins,
            emergency_contact_configured=emergency_configured
        )
        
    except Exception as e:
        logger.error(f"Error getting survival status for user {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de la récupération du statut"
        )


@router.get("/config", response_model=schemas.SurvivalCheckPublic)
async def get_survival_config(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Récupère la configuration du système de survie"""
    try:
        survival_check = db.query(models.SurvivalCheck).filter(
            models.SurvivalCheck.user_id == current_user.id
        ).first()
        
        if not survival_check:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Configuration de survie non trouvée"
            )
        
        # Calculer les informations supplémentaires
        now = datetime.utcnow()
        hours_since = int((now - survival_check.last_check_in).total_seconds() / 3600)
        needs_checkin = hours_since >= survival_check.check_interval_hours
        
        survival_check.hours_since_last_checkin = hours_since
        survival_check.needs_checkin = needs_checkin
        
        return survival_check
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting survival config for user {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de la récupération de la configuration"
        )


@router.put("/config", response_model=schemas.SurvivalCheckPublic)
async def update_survival_config(
    config_update: schemas.SurvivalCheckUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Met à jour la configuration du système de survie"""
    try:
        survival_check = db.query(models.SurvivalCheck).filter(
            models.SurvivalCheck.user_id == current_user.id
        ).first()
        
        if not survival_check:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Configuration de survie non trouvée"
            )
        
        # Mettre à jour les champs
        update_data = config_update.dict(exclude_unset=True)
        for field, value in update_data.items():
            setattr(survival_check, field, value)
        
        survival_check.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(survival_check)
        
        logger.info(f"Survival config updated for user {current_user.id}")
        
        # Calculer les informations supplémentaires
        now = datetime.utcnow()
        hours_since = int((now - survival_check.last_check_in).total_seconds() / 3600)
        needs_checkin = hours_since >= survival_check.check_interval_hours
        
        survival_check.hours_since_last_checkin = hours_since
        survival_check.needs_checkin = needs_checkin
        
        return survival_check
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating survival config for user {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de la mise à jour de la configuration"
        )


@router.delete("/config")
async def delete_survival_config(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Supprime la configuration du système de survie"""
    try:
        survival_check = db.query(models.SurvivalCheck).filter(
            models.SurvivalCheck.user_id == current_user.id
        ).first()
        
        if not survival_check:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Configuration de survie non trouvée"
            )
        
        db.delete(survival_check)
        db.commit()
        
        logger.info(f"Survival config deleted for user {current_user.id}")
        
        return {"message": "Configuration de survie supprimée avec succès"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting survival config for user {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erreur lors de la suppression de la configuration"
        )
