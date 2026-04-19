"""
Carte « temps réel » : positions et alertes visibles selon le cercle de confiance.
- Proximité : pseudonyme + coordonnées légèrement décalées (confidentialité).
- Famille (lien FamilyCircle réciproque ou enregistré) : nom affiché + position exacte.
- Détresse : visible seulement pour la personne concernée et les membres du cercle familial.
"""

from __future__ import annotations

import math
from datetime import datetime
from math import radians, sin, cos, asin, sqrt
from typing import List, Optional, Set, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user
from ..db import get_db

router = APIRouter(prefix="/map", tags=["map"])


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    c = 2 * asin(sqrt(min(1.0, a)))
    return r * c


def _privacy_jitter_lat_lng(user_id: int, lat: float, lng: float) -> Tuple[float, float]:
    """Décalage déterministe ~180–450 m pour les profils « proximité seulement »."""
    u = user_id * 1103515245 + 12345
    dlat = ((u % 1000) - 500) / 2_500_000.0
    dlng = (((u // 1000) % 1000) - 500) / 1_800_000.0 * (1 / max(0.5, abs(math.cos(radians(lat)))))
    return lat + dlat, lng + dlng


def _family_user_ids(db: Session, viewer_id: int) -> Set[int]:
    rows = (
        db.query(models.FamilyCircle)
        .filter(
            or_(
                models.FamilyCircle.user_id == viewer_id,
                models.FamilyCircle.family_member_id == viewer_id,
            )
        )
        .all()
    )
    out: Set[int] = set()
    for row in rows:
        if row.user_id == viewer_id:
            out.add(row.family_member_id)
        else:
            out.add(row.user_id)
    return out


def _latest_locations(db: Session) -> List[models.UserLocation]:
    sub = (
        db.query(
            models.UserLocation.user_id.label("uid"),
            func.max(models.UserLocation.updated_at).label("mx"),
        )
        .group_by(models.UserLocation.user_id)
        .subquery()
    )
    return (
        db.query(models.UserLocation)
        .join(
            sub,
            and_(
                models.UserLocation.user_id == sub.c.uid,
                models.UserLocation.updated_at == sub.c.mx,
            ),
        )
        .all()
    )


def _latest_mood_labels(db: Session, user_ids: List[int]) -> dict[int, Optional[str]]:
    if not user_ids:
        return {}
    sub = (
        db.query(
            models.MoodEvent.user_id.label("uid"),
            func.max(models.MoodEvent.created_at).label("mx"),
        )
        .filter(models.MoodEvent.user_id.in_(user_ids))
        .group_by(models.MoodEvent.user_id)
        .subquery()
    )
    rows = (
        db.query(models.MoodEvent)
        .join(
            sub,
            and_(models.MoodEvent.user_id == sub.c.uid, models.MoodEvent.created_at == sub.c.mx),
        )
        .filter(models.MoodEvent.user_id.in_(user_ids))
        .all()
    )
    return {ev.user_id: ev.mood_label for ev in rows}


@router.post("/location", response_model=schemas.MapLocationSaved)
def update_my_location(
    body: schemas.MapLocationUpdate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    loc = db.query(models.UserLocation).filter(models.UserLocation.user_id == user.id).first()
    if loc:
        loc.latitude = body.lat
        loc.longitude = body.lng
        loc.accuracy = body.accuracy
        loc.updated_at = datetime.utcnow()
    else:
        loc = models.UserLocation(
            user_id=user.id,
            latitude=body.lat,
            longitude=body.lng,
            accuracy=body.accuracy,
        )
        db.add(loc)
    db.commit()
    db.refresh(loc)
    return schemas.MapLocationSaved(ok=True, user_id=user.id, updated_at=loc.updated_at)


@router.get("/snapshot", response_model=schemas.MapSnapshotResponse)
def map_snapshot(
    lat: Optional[float] = Query(None, description="Centre carte (défaut: dernière position enregistrée)"),
    lng: Optional[float] = Query(None),
    radius_m: float = Query(12_000, ge=500, le=100_000),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    center_lat, center_lng = lat, lng
    if center_lat is None or center_lng is None:
        loc = db.query(models.UserLocation).filter(models.UserLocation.user_id == user.id).first()
        if loc:
            center_lat, center_lng = loc.latitude, loc.longitude
        else:
            last_mood = (
                db.query(models.MoodEvent)
                .filter(models.MoodEvent.user_id == user.id)
                .filter(models.MoodEvent.lat.isnot(None), models.MoodEvent.lng.isnot(None))
                .order_by(models.MoodEvent.created_at.desc())
                .first()
            )
            if last_mood:
                center_lat, center_lng = last_mood.lat, last_mood.lng
    if center_lat is None or center_lng is None:
        raise HTTPException(
            status_code=400,
            detail="Indiquez lat/lng ou enregistrez une position (POST /map/location) ou une humeur géolocalisée.",
        )

    family_ids = _family_user_ids(db, user.id)
    latest_locs = _latest_locations(db)
    mood_by_user = _latest_mood_labels(db, [l.user_id for l in latest_locs])

    peers: List[schemas.MapPeerPublic] = []
    for loc in latest_locs:
        uid = loc.user_id
        d = haversine_m(center_lat, center_lng, loc.latitude, loc.longitude)
        if d > radius_m:
            continue
        if uid == user.id:
            u = db.query(models.User).filter(models.User.id == uid).first()
            label = (u.display_name if u else None) or f"Moi #{uid}"
            peers.append(
                schemas.MapPeerPublic(
                    user_id=uid,
                    label=label,
                    lat=loc.latitude,
                    lng=loc.longitude,
                    mood_label=mood_by_user.get(uid),
                    distance_m=round(d, 1),
                    relation="self",
                )
            )
            continue

        is_family = uid in family_ids
        u = db.query(models.User).filter(models.User.id == uid).first()
        if is_family:
            label = (u.display_name if u else None) or f"Proche #{uid}"
            plat, plng = loc.latitude, loc.longitude
            relation = "family"
        else:
            label = f"Anonyme #{uid % 10000:04d}"
            plat, plng = _privacy_jitter_lat_lng(uid, loc.latitude, loc.longitude)
            relation = "proximity"

        peers.append(
            schemas.MapPeerPublic(
                user_id=uid,
                label=label,
                lat=plat,
                lng=plng,
                mood_label=mood_by_user.get(uid),
                distance_m=round(d, 1),
                relation=relation,
            )
        )

    peers.sort(key=lambda p: p.distance_m if p.distance_m is not None else 1e12)

    distress_markers: List[schemas.MapDistressPublic] = []
    active = (
        db.query(models.DistressAlert)
        .filter(models.DistressAlert.status.in_(["active", "pending"]))
        .all()
    )
    for alert in active:
        subject = alert.user_id
        if subject == user.id:
            visible = True
        elif subject in family_ids:
            visible = True
        else:
            visible = False
        if not visible:
            continue
        u = db.query(models.User).filter(models.User.id == subject).first()
        lat_a = alert.location_lat
        lng_a = alert.location_lon
        if lat_a is None or lng_a is None:
            loc_s = db.query(models.UserLocation).filter(models.UserLocation.user_id == subject).first()
            if loc_s:
                lat_a, lng_a = loc_s.latitude, loc_s.longitude
        if lat_a is None or lng_a is None:
            continue
        label = (u.display_name if u else None) or f"Utilisateur #{subject}"
        distress_markers.append(
            schemas.MapDistressPublic(
                alert_id=alert.id,
                user_id=subject,
                label=label,
                severity=alert.severity or "medium",
                status=alert.status or "active",
                lat=lat_a,
                lng=lng_a,
                message=alert.message,
            )
        )

    return schemas.MapSnapshotResponse(
        center_lat=center_lat,
        center_lng=center_lng,
        peers=peers,
        distress_markers=distress_markers,
    )
