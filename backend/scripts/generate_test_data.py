"""
Données de démonstration HumanLink : 10 utilisateurs fictifs (Paris, rayon serré),
humeurs géolocalisées, cercles familiaux, messages, positions, alertes de détresse.

Usage:
  cd backend
  python scripts/generate_test_data.py           # crée si absent (skip si emails démo existent)
  python scripts/generate_test_data.py --replace # supprime les comptes @demo.humanlink.internal puis recrée

Mot de passe commun : DemoHumanLink2026!
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import or_  # noqa: E402

from app import models, auth  # noqa: E402
from app.db import SessionLocal  # noqa: E402

DEMO_EMAIL_SUFFIX = "@demo.humanlink.internal"
DEMO_PASSWORD = "DemoHumanLink2026!"

# Grille autour de Paris (Île-de-France) — même bassin pour matcher « plus proche »
BASE_LAT, BASE_LNG = 48.8566, 2.3522
USER_OFFSETS = [
    (0.000, 0.000),
    (0.004, 0.001),
    (-0.003, 0.002),
    (0.002, -0.004),
    (-0.005, -0.001),
    (0.006, 0.003),
    (-0.002, 0.005),
    (0.001, -0.006),
    (-0.007, 0.002),
    (0.003, 0.007),
]

MOOD_ROTATION = [
    ("joy", 0.85, "Belle journée"),
    ("calm", 0.7, "Repos"),
    ("stress", 0.35, "Charge mentale"),
    ("fatigue", 0.4, "Coup de mou"),
    ("energy", 0.8, "Motivé"),
    ("joy", 0.9, None),
    ("calm", 0.75, "Serein"),
    ("stress", 0.3, "Inquiet pour un proche"),
    ("joy", 0.82, None),
    ("fatigue", 0.45, "Manque de sommeil"),
]

FIRST_NAMES = [
    "Marie",
    "Jean",
    "Sophie",
    "Pierre",
    "Camille",
    "Lucas",
    "Emma",
    "Thomas",
    "Léa",
    "Hugo",
]
LAST_NAMES = [
    "Martin",
    "Bernard",
    "Dubois",
    "Robert",
    "Petit",
    "Durand",
    "Leroy",
    "Moreau",
    "Simon",
    "Michel",
]

# Familles : proches géographiquement + liens explicites
FAMILIES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8, 9],
]

THREAD_MESSAGES = [
    ("Comment tu vas aujourd'hui ?", "Bien, merci — un peu fatiguée mais ça va."),
    ("Tu as des nouvelles de maman ?", "Oui, elle va mieux, rendez-vous jeudi."),
    ("Merci pour ton soutien hier.", "Toujours là pour toi."),
    ("On se voit ce weekend ?", "Samedi après-midi ça marche."),
    ("Je me sens un peu seul…", "Je t'appelle dans 10 minutes."),
]


def _demo_emails() -> list[str]:
    return [f"fictif{i+1:02d}{DEMO_EMAIL_SUFFIX}" for i in range(10)]


def purge_demo_users(db) -> int:
    emails = _demo_emails()
    users = db.query(models.User).filter(models.User.email.in_(emails)).all()
    if not users:
        return 0
    ids = [u.id for u in users]

    db.query(models.Message).filter(
        or_(
            models.Message.sender_id.in_(ids),
            models.Message.recipient_id.in_(ids),
        )
    ).delete(synchronize_session=False)
    db.query(models.Conversation).filter(
        or_(
            models.Conversation.user_one_id.in_(ids),
            models.Conversation.user_two_id.in_(ids),
        )
    ).delete(synchronize_session=False)
    db.query(models.Notification).filter(models.Notification.user_id.in_(ids)).delete(synchronize_session=False)
    db.query(models.Feedback).filter(models.Feedback.user_id.in_(ids)).delete(synchronize_session=False)
    db.query(models.MoodEvent).filter(models.MoodEvent.user_id.in_(ids)).delete(synchronize_session=False)
    db.query(models.UserLocation).filter(models.UserLocation.user_id.in_(ids)).delete(synchronize_session=False)
    db.query(models.SurvivalCheck).filter(models.SurvivalCheck.user_id.in_(ids)).delete(synchronize_session=False)
    db.query(models.DistressAlert).filter(
        or_(models.DistressAlert.user_id.in_(ids), models.DistressAlert.resolved_by.in_(ids))
    ).delete(synchronize_session=False)
    db.query(models.FamilyCircle).filter(
        or_(
            models.FamilyCircle.user_id.in_(ids),
            models.FamilyCircle.family_member_id.in_(ids),
        )
    ).delete(synchronize_session=False)

    for u in users:
        db.delete(u)
    db.commit()
    return len(users)


def seed_users(db):
    existing = (
        db.query(models.User)
        .filter(models.User.email.in_(_demo_emails()))
        .first()
    )
    if existing:
        return None

    users = []
    now = datetime.now(timezone.utc)
    for i in range(10):
        fn, ln = FIRST_NAMES[i], LAST_NAMES[i]
        email = f"fictif{i+1:02d}{DEMO_EMAIL_SUFFIX}"
        u = models.User(
            email=email,
            hashed_password=auth.hash_password(DEMO_PASSWORD),
            display_name=f"{fn} {ln}",
            bio=f"{fn} utilise HumanLink pour rester proche des siens et des personnes à proximité.",
            email_verified="true",
            verification_code=None,
            verification_code_expires=None,
            created_at=now - timedelta(days=30 + i),
            updated_at=now,
        )
        db.add(u)
        db.flush()
        users.append(u)
    db.commit()
    for u in users:
        db.refresh(u)
    return users


def seed_moods_and_locations(db, users):
    now = datetime.now(timezone.utc)
    for i, u in enumerate(users):
        dlat, dlng = USER_OFFSETS[i]
        lat = BASE_LAT + dlat
        lng = BASE_LNG + dlng
        label, score, text = MOOD_ROTATION[i]
        for day in range(5):
            ev = models.MoodEvent(
                user_id=u.id,
                text=text,
                mood_label=label,
                mood_score=score,
                lat=lat + (day * 0.0001),
                lng=lng + (day * 0.0001),
                created_at=now - timedelta(days=4 - day, hours=i),
            )
            db.add(ev)
        loc = models.UserLocation(
            user_id=u.id,
            latitude=lat,
            longitude=lng,
            accuracy=12.0 + i,
            updated_at=now - timedelta(minutes=5 + i),
        )
        db.add(loc)
    db.commit()


def seed_survival(db, users):
    now = datetime.now(timezone.utc)
    for i, u in enumerate(users):
        sc = models.SurvivalCheck(
            user_id=u.id,
            check_interval_hours=48,
            is_active=True,
            last_check_in=now - timedelta(hours=6 + i),
            missed_checkins=1 if i in (2, 7) else 0,
            emergency_contact_name=f"Contact urgence {FIRST_NAMES[i]}",
            emergency_contact_phone=f"06{12 + i:02d}00{10 + i:02d}{20 + i:02d}",
            emergency_contact_email=f"urgence{i}@famille.demo",
            created_at=now - timedelta(days=20),
            updated_at=now,
        )
        db.add(sc)
    db.commit()


def seed_family(db, users):
    now = datetime.now(timezone.utc)
    rel_types = ["parent", "enfant", "frère/sœur", "cousin"]
    for fam in FAMILIES:
        for i, a in enumerate(fam):
            for j, b in enumerate(fam):
                if i == j:
                    continue
                db.add(
                    models.FamilyCircle(
                        user_id=users[a].id,
                        family_member_id=users[b].id,
                        relationship_type=rel_types[(i + j) % len(rel_types)],
                        is_emergency_contact=(j == (i + 1) % len(fam)),
                        created_at=now,
                    )
                )
    db.commit()


def seed_messages(db, users):
    now = datetime.now(timezone.utc)
    pairs = [
        (0, 3),
        (1, 4),
        (2, 5),
        (6, 0),
        (7, 8),
        (3, 9),
    ]
    for a, b in pairs:
        ua, ub = users[a], users[b]
        conv = models.Conversation(
            user_one_id=min(ua.id, ub.id),
            user_two_id=max(ua.id, ub.id),
            created_at=now - timedelta(days=3),
        )
        db.add(conv)
        db.flush()
        for k, (t1, t2) in enumerate(THREAD_MESSAGES):
            db.add(
                models.Message(
                    conversation_id=conv.id,
                    sender_id=ua.id,
                    recipient_id=ub.id,
                    text=t1,
                    created_at=now - timedelta(hours=20 - k),
                    read_at=now - timedelta(hours=19 - k),
                )
            )
            db.add(
                models.Message(
                    conversation_id=conv.id,
                    sender_id=ub.id,
                    recipient_id=ua.id,
                    text=t2,
                    created_at=now - timedelta(hours=19 - k, minutes=15),
                    read_at=now - timedelta(hours=18 - k) if k < 3 else None,
                )
            )
        preview = THREAD_MESSAGES[0][0][:80]
        db.add(
            models.Notification(
                user_id=ub.id,
                type="message",
                title="Nouveau message",
                message=preview,
                icon="💬",
                created_at=now - timedelta(hours=20),
            )
        )
    db.commit()


def seed_distress(db, users):
    """Deux alertes actives : visibles pour la personne et sa famille."""
    now = datetime.now(timezone.utc)
    targets = [users[2], users[7]]
    for u in targets:
        idx = users.index(u)
        dlat, dlng = USER_OFFSETS[idx]
        db.add(
            models.DistressAlert(
                user_id=u.id,
                alert_type="check_in_missed",
                severity="high",
                status="active",
                location_lat=BASE_LAT + dlat,
                location_lon=BASE_LNG + dlng,
                message=f"Check-in manquant — préoccupation pour {u.display_name}",
                created_at=now - timedelta(hours=2),
            )
        )
    db.commit()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--replace",
        action="store_true",
        help="Supprime les comptes démo existants puis recrée toutes les données",
    )
    args = parser.parse_args()

    db = SessionLocal()
    try:
        if args.replace:
            n = purge_demo_users(db)
            print(f"Supprimé {n} utilisateur(s) démo existants.")

        users = seed_users(db)
        if users is None:
            users = (
                db.query(models.User)
                .filter(models.User.email.in_(_demo_emails()))
                .order_by(models.User.email)
                .all()
            )
            if not users:
                print("Aucun utilisateur démo et création refusée (déjà présent?).")
                return
            print("Comptes démo déjà présents — aucune insertion (utilisez --replace).")
            _print_credentials(users)
            return

        seed_moods_and_locations(db, users)
        seed_survival(db, users)
        seed_family(db, users)
        seed_messages(db, users)
        seed_distress(db, users)

        print("Données démo créées : 10 utilisateurs, humeurs+GPS, familles, messages, alertes.")
        _print_credentials(users)
    except Exception as e:
        print(f"Erreur: {e}")
        import traceback

        traceback.print_exc()
        db.rollback()
    finally:
        db.close()


def _print_credentials(users):
    print("")
    print("Identifiants (tous les comptes fictif01 … fictif10) :")
    print(f"  Email   : fictif01{DEMO_EMAIL_SUFFIX} … fictif10{DEMO_EMAIL_SUFFIX}")
    print(f"  Mot de passe : {DEMO_PASSWORD}")
    print("")
    print("API carte : GET /map/snapshot (Bearer) — POST /map/location pour mettre à jour la position.")


if __name__ == "__main__":
    main()
