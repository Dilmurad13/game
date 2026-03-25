from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    database_url: str
    cors_origins: str = "http://localhost:5173"
    redis_url: str = ""


settings = Settings()

