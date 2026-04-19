from pydantic_settings import BaseSettings
from pydantic import Field
import os
from pathlib import Path


class Settings(BaseSettings):
    app_name: str = Field(default="HumanLink API")
    debug: bool = Field(default=True)

    # Database - Supabase PostgreSQL (requis)
    database_url: str = Field(..., description="SQLAlchemy connection string vers Supabase PostgreSQL")
    
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        # S'assurer que database_url est une chaîne UTF-8 valide
        if isinstance(self.database_url, bytes):
            try:
                self.database_url = self.database_url.decode('utf-8')
            except UnicodeDecodeError:
                self.database_url = self.database_url.decode('latin-1')
        
        # Nettoyer DATABASE_URL : supprimer tout texte après sslmode=require
        import re
        # Nettoyer d'abord les espaces et caractères invisibles
        original_url = self.database_url
        self.database_url = self.database_url.strip()
        
        # Supprimer tout ce qui suit sslmode=require (y compris #, commentaires, espaces, etc.)
        # Utiliser regex pour être plus robuste
        if 'sslmode=require' in self.database_url:
            # Pattern pour trouver sslmode=require et tout ce qui suit (y compris #, espaces, etc.)
            # et le remplacer par juste sslmode=require
            pattern = r'(sslmode=require)[#\s&].*'
            cleaned = re.sub(pattern, r'\1', self.database_url)
            
            # Si le nettoyage a changé quelque chose, utiliser la version nettoyée
            if cleaned != self.database_url:
                self.database_url = cleaned
            
            # Double vérification : s'assurer qu'il n'y a rien après sslmode=require
            sslmode_pos = self.database_url.find('sslmode=require')
            if sslmode_pos != -1:
                end_pos = sslmode_pos + len('sslmode=require')
                if end_pos < len(self.database_url):
                    next_char = self.database_url[end_pos:end_pos+1]
                    # Si ce n'est pas un séparateur valide (&) ou la fin, supprimer
                    if next_char not in ['&', '']:
                        self.database_url = self.database_url[:end_pos]
        
        # Nettoyer aussi les caractères invisibles et espaces en fin de ligne
        self.database_url = self.database_url.rstrip()
        
        # Log de débogage si le nettoyage a changé quelque chose
        if original_url != self.database_url:
            print(f"🔧 DATABASE_URL nettoyé:")
            print(f"   Avant: {original_url[:100]}...")
            print(f"   Après: {self.database_url[:100]}...")
        
        # Vérifier que nous utilisons Supabase PostgreSQL, pas SQLite
        if self.database_url.startswith("sqlite"):
            raise ValueError(
                "❌ ERREUR: SQLite n'est pas autorisé. "
                "Ce projet utilise uniquement Supabase PostgreSQL. "
                "Veuillez configurer DATABASE_URL dans le fichier .env avec votre connexion Supabase."
            )
        
        if not self.database_url.startswith("postgresql"):
            raise ValueError(
                f"❌ ERREUR: DATABASE_URL doit pointer vers Supabase PostgreSQL. "
                f"URL actuelle: {self.database_url[:50]}..."
            )

    # Supabase (optional, used when deploying with Supabase Postgres)
    supabase_url: str | None = Field(default=None)
    supabase_anon_key: str | None = Field(default=None)
    supabase_service_role_key: str | None = Field(default=None)

    # Auth
    jwt_secret_key: str = Field(default="dev-secret-change")
    jwt_algorithm: str = Field(default="HS256")
    access_token_expire_minutes: int = Field(default=60 * 24)

    # Matching radius in meters
    default_matching_radius_m: int = Field(default=1500)

    # OpenAI (optional)
    openai_api_key: str | None = Field(default=None)
    openai_emotion_model: str = Field(default="gpt-4o-mini")

    # Email configuration
    email_user: str | None = Field(default=None)
    email_pass: str | None = Field(default=None)
    email_host: str = Field(default="smtp.gmail.com")
    email_port: int = Field(default=587)
    verification_code_expire_minutes: int = Field(default=15)

    # API Keys
    serpapi_api_key: str | None = Field(default=None)

    # Figma
    figma_token: str | None = Field(default=None, description="Personal Access Token Figma (Bearer)")

    class Config:
        # Chercher le .env dans le répertoire backend/ (parent de app/)
        env_file = str(Path(__file__).parent.parent / ".env")
        # Permettre les noms de variables d'environnement en majuscules
        case_sensitive = False
        # Permettre les champs supplémentaires (pour compatibilité)
        extra = "ignore"


settings = Settings()


