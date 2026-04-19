import asyncio
import logging
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger
from .db import SessionLocal
from .jobs.survival_check import check_survival_status

logger = logging.getLogger(__name__)

# Scheduler global
scheduler = AsyncIOScheduler()

def start_scheduler():
    """Démarre le scheduler pour les jobs automatiques"""
    try:
        # Ajouter le job de vérification de survie (toutes les heures)
        scheduler.add_job(
            check_survival_status,
            trigger=IntervalTrigger(hours=1),
            id="survival_check",
            name="Vérification de survie des utilisateurs",
            replace_existing=True,
            max_instances=1,  # Éviter les exécutions multiples
            misfire_grace_time=300,  # 5 minutes de tolérance
        )
        
        # Démarrer le scheduler
        scheduler.start()
        logger.info("Scheduler started successfully - Survival check job scheduled every hour")
        
    except Exception as e:
        logger.error(f"Failed to start scheduler: {e}")

def stop_scheduler():
    """Arrête le scheduler"""
    try:
        scheduler.shutdown()
        logger.info("Scheduler stopped successfully")
    except Exception as e:
        logger.error(f"Error stopping scheduler: {e}")

def get_scheduler_status():
    """Retourne le statut du scheduler"""
    return {
        "running": scheduler.running,
        "jobs": [
            {
                "id": job.id,
                "name": job.name,
                "next_run_time": job.next_run_time.isoformat() if job.next_run_time else None,
            }
            for job in scheduler.get_jobs()
        ]
    }
