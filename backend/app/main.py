from datetime import datetime

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from .config import settings
from .routers import auth as auth_router
from .routers import mood as mood_router
from .routers import match as match_router
from .routers import feedback as feedback_router
from .routers import places as places_router
from .routers import chat as chat_router
from .routers import notifications as notifications_router
from .routers import feed as feed_router
from .routers import design as design_router
from .routers import survival as survival_router
from .routers import map_live as map_live_router
from .db import Base, engine
from .models import User, MoodEvent, Feedback, Conversation, Message, Notification
from .scheduler import start_scheduler, stop_scheduler, get_scheduler_status


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, debug=settings.debug)
    
    app.mount("/static", StaticFiles(directory="static"), name="static")
    templates = Jinja2Templates(directory="templates")

    # Vérifier que nous utilisons Supabase
    print("\n" + "="*60)
    print("CONFIGURATION SUPABASE")
    print("="*60)
    if settings.database_url.startswith("postgresql"):
        # Masquer le mot de passe dans l'URL pour l'affichage
        db_url_display = settings.database_url
        if "@" in db_url_display:
            parts = db_url_display.split("@")
            if ":" in parts[0]:
                user_pass = parts[0].split(":")
                if len(user_pass) >= 2:
                    db_url_display = f"{user_pass[0]}:****@{parts[1]}"
        print(f"[OK] Connexion a Supabase PostgreSQL configuree")
        print(f"     URL: {db_url_display}")
    else:
        print(f"[ATTENTION] Base de donnees non-Supabase detectee: {settings.database_url[:50]}...")
    
    # Créer les tables au démarrage si elles n'existent pas
    # Note: Ne pas faire planter le serveur si la connexion échoue (problème réseau temporaire)
    print(f"\nVerification des tables dans Supabase...")
    try:
        Base.metadata.create_all(bind=engine)
        print("[OK] [Supabase] Tables verifiees/creees avec succes dans Supabase")
        print("="*60 + "\n")
    except Exception as e:
        error_msg = str(e)
        if "Connection timed out" in error_msg or "timeout" in error_msg.lower():
            print(f"[AVERTISSEMENT] Connexion a Supabase echouee (timeout)")
            print("   Le serveur demarre quand meme, mais les tables doivent etre creees manuellement.")
            print("   Solutions:")
            print("      1. Creez les tables via Supabase Dashboard > SQL Editor (copiez database/schema.sql)")
            print("      2. Verifiez votre connexion internet et reessayez: python init_supabase_tables.py")
            print("      3. Verifiez que votre projet Supabase est actif (pas en pause)")
        else:
            print(f"[AVERTISSEMENT] Impossible de creer les tables dans Supabase: {e}")
            print("   Executez: python init_supabase_tables.py pour initialiser les tables")
            print("   Ou creez les tables manuellement via Supabase Dashboard > SQL Editor")
        # Ne pas faire planter le serveur - l'utilisateur peut créer les tables manuellement

    # Configuration CORS pour permettre les requêtes depuis l'application web Expo
    # Note: On ne peut pas utiliser "*" avec allow_credentials=True, donc on liste explicitement les origines
    # En développement, on autorise toutes les origines localhost avec des ports communs
    allowed_origins = [
        "http://localhost:8081",      # Expo web dev server (port Metro) - IMPORTANT pour CORS
        "http://localhost:8083",      # Expo web dev server (port par défaut)
        "http://localhost:19006",     # Expo web alternative port
        "http://127.0.0.1:8081",      # Expo web dev server (127.0.0.1) - IMPORTANT pour CORS
        "http://127.0.0.1:8083",
        "http://127.0.0.1:19006",
        "http://localhost:3000",      # React dev server / webpack-dev-server
        "http://127.0.0.1:3000",      # React dev server (127.0.0.1)
        "http://localhost:5173",      # Vite dev server (si utilisé)
        "http://127.0.0.1:5173",      # Vite dev server (127.0.0.1)
        # Ajouter d'autres ports communs pour le développement
        "http://localhost:19000",     # Expo alternative
        "http://127.0.0.1:19000",
        "http://localhost:19001",
        "http://127.0.0.1:19001",
        # Ajouter des ports Expo supplémentaires
        "http://localhost:19000",
        "http://localhost:19001",
        "http://localhost:19002",
        "http://127.0.0.1:19000",
        "http://127.0.0.1:19001",
        "http://127.0.0.1:19002",
    ]
    
    # En mode développement, autoriser aussi toutes les origines localhost (plus permissif)
    if settings.debug:
        # Pour FastAPI CORSMiddleware, on utilise allow_origin_regex en développement
        # Cela autorise toutes les origines localhost avec n'importe quel port
        cors_config = {
            "allow_origin_regex": r"https?://(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?",
            "allow_credentials": True,
            "allow_methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
            "allow_headers": ["*"],
            "expose_headers": ["*"],
            "max_age": 3600,
        }
    else:
        cors_config = {
            "allow_origins": allowed_origins,
            "allow_credentials": True,
            "allow_methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
            "allow_headers": ["*"],
            "expose_headers": ["*"],
            "max_age": 3600,
        }
    
    print("\n" + "="*60)
    print("CONFIGURATION CORS")
    print("="*60)
    if settings.debug:
        print(f"Mode: DEVELOPPEMENT (toutes les origines localhost autorisees)")
        print(f"Pattern regex: https?://(localhost|127.0.0.1|0.0.0.0)(:\\d+)?")
    else:
        print(f"Mode: PRODUCTION")
        print(f"Origines autorisees: {allowed_origins}")
    print("="*60 + "\n")
    
    # Configuration CORS - IMPORTANT: Le middleware doit être ajouté AVANT les routes
    app.add_middleware(
        CORSMiddleware,
        **cors_config
    )

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/", response_class=HTMLResponse, tags=["meta"])
    def landing(request: Request):
        return templates.TemplateResponse(
            "index.html",
            {
                "request": request,
                "app_name": settings.app_name,
                "year": datetime.utcnow().year,
            },
        )

    @app.get("/status", tags=["meta"])
    def status():
        return {
            "name": settings.app_name,
            "version": "0.1.0",
            "status": "online",
            "docs": "/docs",
            "health": "/health",
        }

    app.include_router(auth_router.router)
    app.include_router(mood_router.router)
    app.include_router(match_router.router)
    app.include_router(feedback_router.router)
    app.include_router(places_router.router)
    app.include_router(chat_router.router)
    app.include_router(notifications_router.router)
    app.include_router(feed_router.router)
    app.include_router(design_router.router)
    app.include_router(survival_router.router)
    app.include_router(map_live_router.router)
    
    # Démarrer le scheduler pour les jobs automatiques
    try:
        start_scheduler()
        print("[OK] Scheduler démarré - Vérification de survie toutes les heures")
    except Exception as e:
        print(f"[WARNING] Erreur lors du démarrage du scheduler: {e}")
    
    @app.get("/scheduler/status", tags=["system"])
    def scheduler_status():
        """Retourne le statut du scheduler"""
        return get_scheduler_status()
    
    return app


app = create_app()
