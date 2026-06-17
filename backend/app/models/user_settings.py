from typing import Optional
from sqlalchemy import String, ForeignKey, Integer, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

class UserSettings(Base):
    __tablename__ = "user_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    
    # LLM Settings
    llm_provider: Mapped[str] = mapped_column(String, default="openai")
    llm_api_key: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    llm_base_url: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    llm_model: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    
    # Generic JSON bag for other UI preferences (theme, etc)
    preferences: Mapped[Optional[dict]] = mapped_column(JSON, default=dict)

    # Relationships
    user: Mapped["User"] = relationship(back_populates="settings")

    def __repr__(self) -> str:
        return f"Settings(user_id={self.user_id})"
    
    def __str__(self) -> str:
        return f"Settings for user {self.user_id}"
