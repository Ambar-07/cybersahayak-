from datetime import datetime, timedelta, timezone
from collections import defaultdict
from typing import Dict, Any, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.orm import IncidentORM, ScanRecordORM, GameProfileORM, UserORM
from app.core.auth import get_current_user

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


def _format_time_ago(dt: datetime) -> str:
    if not dt:
        return "Recently"
    now = datetime.now(timezone.utc)
    target = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    diff = now - target
    seconds = int(diff.total_seconds())
    if seconds < 60:
        return "Just now"
    elif seconds < 3600:
        mins = seconds // 60
        return f"{mins} min{'s' if mins > 1 else ''} ago"
    elif seconds < 86400:
        hours = seconds // 3600
        return f"{hours} hour{'s' if hours > 1 else ''} ago"
    elif seconds < 604800:
        days = seconds // 86400
        return f"{days} day{'s' if days > 1 else ''} ago"
    else:
        return dt.strftime("%b %d")


@router.get("/dashboard")
def get_dashboard_analytics(
    db: Session = Depends(get_db),
    current_user: UserORM = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Returns global aggregated data for high-level SOC charts.
    """
    incidents = db.query(IncidentORM).all()

    now = datetime.now(timezone.utc)
    trends = {}
    for i in range(6, -1, -1):
        day = (now - timedelta(days=i)).strftime("%b %d")
        trends[day] = 0

    severity_counts = defaultdict(int)
    status_counts = defaultdict(int)

    for inc in incidents:
        sev = inc.severity.capitalize() if inc.severity else "Unknown"
        severity_counts[sev] += 1

        stat = inc.status.capitalize() if inc.status else "Unknown"
        status_counts[stat] += 1

        if inc.created_at:
            day_str = inc.created_at.strftime("%b %d")
            if day_str in trends:
                trends[day_str] += 1

    trend_data = [{"date": k, "count": v} for k, v in trends.items()]
    severity_data = [{"name": k, "value": v} for k, v in severity_counts.items()]

    return {
        "incidents_over_time": trend_data,
        "severity_distribution": severity_data,
        "status_distribution": status_counts
    }


@router.get("/user-dashboard")
def get_user_dashboard(
    db: Session = Depends(get_db),
    current_user: UserORM = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Returns personalized security analytics, 7-day trends, and activity for the logged-in user.
    """
    now = datetime.now(timezone.utc)

    # 1. User Scans
    user_scans = (
        db.query(ScanRecordORM)
        .filter(ScanRecordORM.user_id == current_user.id)
        .order_by(ScanRecordORM.created_at.desc())
        .all()
    )
    total_scans = len(user_scans)
    threats_blocked = sum(1 for s in user_scans if s.verdict in ("malicious", "suspicious"))

    # 2. User Game Profile
    game_profile = (
        db.query(GameProfileORM)
        .filter(GameProfileORM.user_id == current_user.id)
        .first()
    )
    games_played = game_profile.highest_round if game_profile else 0
    streak = game_profile.current_streak if game_profile else 0

    # 3. User Incidents
    user_incidents = (
        db.query(IncidentORM)
        .filter(IncidentORM.reported_by == current_user.username)
        .order_by(IncidentORM.created_at.desc())
        .all()
    )
    open_incidents = sum(1 for inc in user_incidents if inc.status in ("open", "investigating"))

    # 4. Dynamic Safety Score
    if total_scans == 0 and open_incidents == 0:
        safety_score = 100
    else:
        penalty = (threats_blocked * 8) + (open_incidents * 12)
        bonus = (streak * 2) + min(10, total_scans * 1)
        safety_score = min(100, max(50, 100 - penalty + bonus))

    # 5. Rolling 7-day Activity Trends (Scans + Game Plays + Incidents)
    days = []
    day_counts = {}
    for i in range(6, -1, -1):
        d = now - timedelta(days=i)
        day_key = d.strftime("%b %d")
        days.append(day_key)
        day_counts[day_key] = 0

    for s in user_scans:
        if s.created_at:
            s_time = s.created_at if s.created_at.tzinfo else s.created_at.replace(tzinfo=timezone.utc)
            if (now - s_time).days <= 7:
                key = s_time.strftime("%b %d")
                if key in day_counts:
                    day_counts[key] += 1

    if game_profile and game_profile.last_played_at:
        g_time = game_profile.last_played_at if game_profile.last_played_at.tzinfo else game_profile.last_played_at.replace(tzinfo=timezone.utc)
        if (now - g_time).days <= 7:
            key = g_time.strftime("%b %d")
            if key in day_counts:
                day_counts[key] += 1

    for inc in user_incidents:
        if inc.created_at:
            inc_time = inc.created_at if inc.created_at.tzinfo else inc.created_at.replace(tzinfo=timezone.utc)
            if (now - inc_time).days <= 7:
                key = inc_time.strftime("%b %d")
                if key in day_counts:
                    day_counts[key] += 1

    trend_points = [
        {"day": day, "count": day_counts[day], "x": idx, "y": day_counts[day]}
        for idx, day in enumerate(days)
    ]

    # 6. Combined Recent Activity Stream
    activities = []
    for s in user_scans[:6]:
        if s.scan_type == "url":
            type_label = "Link Checker"
        elif s.scan_type == "message":
            type_label = "SMS Scanner"
        else:
            type_label = "Hash Scanner"

        target_preview = s.target[:40] + ("..." if len(s.target) > 40 else "")
        is_safe = s.verdict == "safe"
        title = f"Checked {target_preview}" if is_safe else f"Blocked malicious {target_preview}"
        activities.append({
            "id": f"scan-{s.id}",
            "title": title,
            "source": type_label,
            "time": _format_time_ago(s.created_at),
            "timestamp": s.created_at.isoformat() if s.created_at else "",
            "safe": is_safe,
        })

    if game_profile and game_profile.last_played_at:
        activities.append({
            "id": f"game-{current_user.id}",
            "title": f"Played Spot the Scam (Round {game_profile.highest_round})",
            "source": "Game",
            "time": _format_time_ago(game_profile.last_played_at),
            "timestamp": game_profile.last_played_at.isoformat(),
            "safe": True,
        })

    for inc in user_incidents[:3]:
        activities.append({
            "id": f"inc-{inc.id}",
            "title": f"Reported: {inc.title[:35]}",
            "source": "Incident Report",
            "time": _format_time_ago(inc.created_at),
            "timestamp": inc.created_at.isoformat() if inc.created_at else "",
            "safe": inc.status == "closed",
        })

    activities.sort(key=lambda a: a.get("timestamp") or "", reverse=True)
    recent_activity = activities[:5]

    # 7. Status Banner Message
    if open_incidents > 0:
        status_message = f"Attention: You have {open_incidents} active incident(s) under review."
        status_type = "warning"
    elif threats_blocked > 0 and user_scans and user_scans[0].verdict != "safe":
        status_message = "Recent high-risk threat was blocked! Stay vigilant."
        status_type = "caution"
    else:
        status_message = "You are doing great! No immediate security actions needed."
        status_type = "good"

    return {
        "metrics": {
            "total_scans": str(total_scans),
            "threats_blocked": str(threats_blocked),
            "games_played": str(games_played),
            "safety_score": f"{safety_score}%",
            "streak": streak,
            "open_incidents": open_incidents,
        },
        "trends": trend_points,
        "recent_activity": recent_activity,
        "status": {
            "message": status_message,
            "type": status_type
        }
    }
