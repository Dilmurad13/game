from typing import Optional

from pydantic import BaseModel, Field


class ClickRequest(BaseModel):
    """Request payload for user click."""

    user_id: int = Field(..., ge=1)
    timestamp: int = Field(..., ge=0, description="Milliseconds since epoch.")


class ClickResponse(BaseModel):
    """Response payload after processing a click."""

    scored: bool
    points: int
    user_score: int


class AdminEventRequest(BaseModel):
    """Admin payload to create a real game event (test)."""

    event_type: str = Field(..., min_length=1)
    actual_time: Optional[int] = Field(
        default=None,
        ge=0,
        description="Milliseconds since epoch (server time).",
    )


class AdminEventResponse(BaseModel):
    """Admin response describing created event."""

    id: int
    event_type: str
    actual_time: int


class LeaderboardItem(BaseModel):
    user_id: int
    username: str
    score: int


class LeaderboardResponse(BaseModel):
    items: list[LeaderboardItem]

