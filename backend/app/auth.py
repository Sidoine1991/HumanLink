from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import jwt, JWTError
import bcrypt
from fastapi import HTTPException, status, Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from . import models


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")


def verify_password(plain: str, hashed: str) -> bool:
    # Utiliser directement bcrypt pour la vérification
    try:
        return bcrypt.checkpw(plain.encode('utf-8'), hashed.encode('utf-8'))
    except:
        # Fallback sur passlib si bcrypt échoue
        from passlib.context import CryptContext
        pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
        return pwd_context.verify(plain, hashed)


def hash_password(password: str) -> str:
    # Utiliser directement bcrypt avec gestion de la limite de 72 bytes
    password_bytes = password.encode('utf-8')
    # Tronquer à 72 bytes (limite de bcrypt)
    if len(password_bytes) > 72:
        password_bytes = password_bytes[:72]
    
    # Générer le hash avec bcrypt directement
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')


def create_access_token(user_id: int, expires_delta: Optional[timedelta] = None) -> str:
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.access_token_expire_minutes))
    to_encode = {"sub": str(user_id), "exp": expire}
    return jwt.encode(to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def get_current_user(db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)) -> models.User:
    """Récupère l'utilisateur actuel depuis Supabase via le token JWT."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        sub = payload.get("sub")
        if sub is None:
            raise credentials_exception
        user_id = int(sub)
        print(f"[Supabase] Recherche de l'utilisateur ID={user_id} dans Supabase...")
    except (JWTError, ValueError):
        raise credentials_exception

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        print(f"[ERREUR] [Supabase] Utilisateur ID={user_id} non trouve dans Supabase")
        raise credentials_exception
    print(f"[OK] [Supabase] Utilisateur trouve dans Supabase: ID={user.id}, Email={user.email}")
    return user


