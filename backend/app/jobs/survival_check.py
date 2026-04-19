import asyncio
import logging
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from ..db import SessionLocal
from ..models import SurvivalCheck, User
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os

logger = logging.getLogger(__name__)

# Configuration email (à adapter selon vos besoins)
SMTP_SERVER = os.getenv("SMTP_SERVER", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
FROM_EMAIL = os.getenv("FROM_EMAIL", SMTP_USERNAME)


async def check_survival_status():
    """Vérifie le statut de survie de tous les utilisateurs actifs"""
    logger.info("Starting survival check job...")
    
    db = SessionLocal()
    try:
        # Récupérer tous les utilisateurs avec un système de survie actif
        active_checks = db.query(SurvivalCheck).filter(
            SurvivalCheck.is_active == True
        ).all()
        
        logger.info(f"Found {len(active_checks)} active survival checks")
        
        for survival_check in active_checks:
            await process_user_survival_check(survival_check, db)
            
        db.commit()
        logger.info("Survival check job completed successfully")
        
    except Exception as e:
        logger.error(f"Error in survival check job: {e}")
        db.rollback()
    finally:
        db.close()


async def process_user_survival_check(survival_check: SurvivalCheck, db: Session):
    """Traite le check de survie pour un utilisateur spécifique"""
    now = datetime.utcnow()
    last_check = survival_check.last_check_in
    hours_since_check = (now - last_check).total_seconds() / 3600
    interval_hours = survival_check.check_interval_hours
    
    logger.info(f"Processing user {survival_check.user_id}: "
                f"{hours_since_check:.1f}h since last check, "
                f"interval: {interval_hours}h")
    
    # Si l'utilisateur est en retard
    if hours_since_check > interval_hours:
        # Calculer combien de check-ins ont été manqués
        missed_count = int(hours_since_check // interval_hours)
        
        if missed_count > survival_check.missed_checkins:
            # Nouveaux check-ins manqués
            survival_check.missed_checkins = missed_count
            
            # Envoyer une alerte si c'est le premier check manqué
            if missed_count == 1:
                await send_first_alert(survival_check, db)
            # Envoyer une alerte urgente si plusieurs check-ins manqués
            elif missed_count >= 3:
                await send_urgent_alert(survival_check, db)
            
            logger.warning(f"User {survival_check.user_id} missed {missed_count} check-ins")


async def send_first_alert(survival_check: SurvivalCheck, db: Session):
    """Envoie la première alerte aux contacts d'urgence"""
    logger.info(f"Sending first alert for user {survival_check.user_id}")
    
    # Récupérer les informations de l'utilisateur
    user = db.query(User).filter(User.id == survival_check.user_id).first()
    if not user:
        logger.error(f"User {survival_check.user_id} not found")
        return
    
    # Préparer le message
    subject = f"🚨 Alerte HumanLink - {user.display_name or user.email}"
    
    message = f"""
    Bonjour {survival_check.emergency_contact_name},
    
    Ceci est un message automatique du système de sécurité HumanLink.
    
    {user.display_name or user.email} n'a pas fait de check-in depuis {survival_check.check_interval_hours} heures.
    
    Dernier check-in: {survival_check.last_check_in.strftime('%Y-%m-%d %H:%M:%S')} UTC
    
    Merci de prendre contact avec {user.display_name or 'cette personne'} pour vérifier que tout va bien.
    
    Si vous ne parvenez pas à joindre cette personne, veuillez contacter les services d'urgence appropriés.
    
    Cordialement,
    L'équipe HumanLink
    """
    
    # Envoyer l'email
    if survival_check.emergency_contact_email:
        await send_email(
            to_email=survival_check.emergency_contact_email,
            subject=subject,
            message=message
        )
    
    # Marquer que l'alerte a été envoyée
    survival_check.last_alert_sent = datetime.utcnow()


async def send_urgent_alert(survival_check: SurvivalCheck, db: Session):
    """Envoie une alerte urgente (plusieurs check-ins manqués)"""
    logger.info(f"Sending urgent alert for user {survival_check.user_id}")
    
    # Récupérer les informations de l'utilisateur
    user = db.query(User).filter(User.id == survival_check.user_id).first()
    if not user:
        logger.error(f"User {survival_check.user_id} not found")
        return
    
    # Préparer le message urgent
    subject = f"🚨🚨 URGENT HumanLink - {user.display_name or user.email}"
    
    message = f"""
    🚨 ALERTE URGENTE 🚨
    
    Bonjour {survival_check.emergency_contact_name},
    
    Ceci est une alerte URGENTE du système de sécurité HumanLink.
    
    {user.display_name or user.email} a manqué {survival_check.missed_checkins} check-ins consécutifs.
    
    Dernier check-in: {survival_check.last_check_in.strftime('%Y-%m-%d %H:%M:%S')} UTC
    Retard: {(datetime.utcnow() - survival_check.last_check_in).total_seconds() / 3600:.1f} heures
    
    ⚠️ ACTION REQUISE IMMÉDIATEMENT ⚠️
    
    Veuillez contacter {user.display_name or 'cette personne'} immédiatement.
    Si vous ne parvenez pas à la/le joindre, contactez les services d'urgence sans délai.
    
    Informations de contact d'urgence configurées:
    Nom: {survival_check.emergency_contact_name or 'Non spécifié'}
    Téléphone: {survival_check.emergency_contact_phone or 'Non spécifié'}
    Email: {survival_check.emergency_contact_email or 'Non spécifié'}
    
    Cordialement,
    L'équipe HumanLink
    """
    
    # Envoyer l'email urgent
    if survival_check.emergency_contact_email:
        await send_email(
            to_email=survival_check.emergency_contact_email,
            subject=subject,
            message=message
        )
    
    # Ici on pourrait aussi ajouter l'envoi de SMS ou d'appels automatiques
    # await send_sms_alert(survival_check, user)
    
    # Marquer que l'alerte urgente a été envoyée
    survival_check.last_alert_sent = datetime.utcnow()


async def send_email(to_email: str, subject: str, message: str):
    """Envoie un email via SMTP"""
    if not SMTP_USERNAME or not SMTP_PASSWORD:
        logger.warning("SMTP credentials not configured, skipping email send")
        return
    
    try:
        msg = MIMEMultipart()
        msg['From'] = FROM_EMAIL
        msg['To'] = to_email
        msg['Subject'] = subject
        
        msg.attach(MIMEText(message, 'plain'))
        
        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(SMTP_USERNAME, SMTP_PASSWORD)
        text = msg.as_string()
        server.sendmail(FROM_EMAIL, to_email, text)
        server.quit()
        
        logger.info(f"Email sent successfully to {to_email}")
        
    except Exception as e:
        logger.error(f"Failed to send email to {to_email}: {e}")


def run_survival_check():
    """Fonction principale pour exécuter le job de survie"""
    asyncio.run(check_survival_status())


if __name__ == "__main__":
    # Pour tester manuellement
    run_survival_check()
