import time
from typing import Iterator

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .database import Base, SessionLocal, engine
from .models import Click, GameEvent, User
from .schemas import (
    AdminEventRequest,
    AdminEventResponse,
    ClickRequest,
    ClickResponse,
    LeaderboardItem,
    LeaderboardResponse,
)

app = FastAPI(title="Event Tracker Live")

redis_client: Redis | None = None
if settings.redis_url:
    redis_client = Redis.from_url(settings.redis_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.cors_origins.split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.on_event("startup")
def on_startup() -> None:
    # Postgres в docker-compose может подниматься чуть позже.
    last_error: Exception | None = None
    for _ in range(10):
        try:
            Base.metadata.create_all(bind=engine)
            return
        except Exception as exc:  # pragma: no cover - depends on timing
            last_error = exc
            time.sleep(1)

    if last_error:
        raise last_error


def _get_or_create_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is not None:
        return user

    # Для MVP создаем пользователя по `user_id`.
    user = User(id=user_id, username=f"user_{user_id}", score=0)
    db.add(user)
    db.flush()
    return user


def _maybe_update_redis(user: User) -> None:
    if not redis_client:
        return
    try:
        # Sorted set: member=user_id, score=user.score
        redis_client.zadd("leaderboard", {str(user.id): float(user.score)})
    except Exception:
        # Redis не обязателен для корректности: всегда fallback на Postgres.
        return


@app.post("/click", response_model=ClickResponse)
def click(payload: ClickRequest, db: Session = Depends(get_db)) -> ClickResponse:
    click_ts = payload.timestamp

    user = _get_or_create_user(db, payload.user_id)

    # Берем GameEvent, созданные "недавно" (за последние 5 секунд),
    # и которые попали в окно +-2 секунды относительно времени клика.
    candidates = (
        db.query(GameEvent)
        .filter(
            GameEvent.actual_time >= click_ts - 5000,
            GameEvent.actual_time <= click_ts + 5000,
            func.abs(GameEvent.actual_time - click_ts) <= 2000,
        )
        .all()
    )

    # Записываем клик в историю всегда (для антидублей).
    if not candidates:
        new_click = Click(user_id=user.id, timestamp=click_ts)
        db.add(new_click)
        db.commit()
        return ClickResponse(scored=False, points=0, user_score=user.score)

    # Если несколько событий подходят, выбираем ближайшее по времени.
    matched_event = min(candidates, key=lambda e: abs(e.actual_time - click_ts))
    diff_ms = abs(matched_event.actual_time - click_ts)

    # Проверяем историю кликов пользователя рядом с этим событием,
    # чтобы не начислять очки повторно.
    existing_click = (
        db.query(Click)
        .filter(
            Click.user_id == user.id,
            Click.timestamp.between(
                matched_event.actual_time - 2000,
                matched_event.actual_time + 2000,
            ),
        )
        .first()
    )

    points = max(0, int(100 - (diff_ms / 10)))

    new_click = Click(user_id=user.id, timestamp=click_ts)
    db.add(new_click)

    scored_now = False
    if existing_click is None and points > 0:
        user.score += points
        scored_now = True
        _maybe_update_redis(user)

    db.commit()

    return ClickResponse(
        scored=scored_now,
        points=points if scored_now else 0,
        user_score=user.score,
    )


@app.post("/admin/event", response_model=AdminEventResponse)
def admin_event(payload: AdminEventRequest, db: Session = Depends(get_db)) -> AdminEventResponse:
    now_ms = int(time.time() * 1000)
    actual_time = payload.actual_time if payload.actual_time is not None else now_ms

    event = GameEvent(event_type=payload.event_type, actual_time=actual_time)
    db.add(event)
    db.commit()
    db.refresh(event)

    return AdminEventResponse(
        id=event.id,
        event_type=event.event_type,
        actual_time=event.actual_time,
    )


@app.get("/leaderboard", response_model=LeaderboardResponse)
def leaderboard(db: Session = Depends(get_db)) -> LeaderboardResponse:
    if redis_client:
        try:
            pairs = redis_client.zrevrange(
                "leaderboard",
                0,
                9,
                withscores=True,
            )
            ids = [int(member) for member, _score in pairs]
            if ids:
                users = db.execute(select(User).where(User.id.in_(ids))).scalars().all()
                user_map = {u.id: u for u in users}
                items: list[LeaderboardItem] = []
                for member, score in pairs:
                    user_id = int(member)
                    user = user_map.get(user_id)
                    if not user:
                        continue
                    items.append(
                        LeaderboardItem(
                            user_id=user.id,
                            username=user.username,
                            score=int(score),
                        )
                    )
                return LeaderboardResponse(items=items)
        except Exception:
            # Если Redis недоступен/не настроен, возвращаем из Postgres.
            pass

    users = (
        db.query(User)
        .order_by(User.score.desc())
        .limit(10)
        .all()
    )

    items = [
        LeaderboardItem(user_id=u.id, username=u.username, score=u.score)
        for u in users
    ]
    return LeaderboardResponse(items=items)

