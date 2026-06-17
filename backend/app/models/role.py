from datetime import datetime
from sqlalchemy import String, Integer, DateTime, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[str] = mapped_column(String(255), nullable=True)
    system_prompt: Mapped[str] = mapped_column(Text)
    
    # Optional: Link to user who created it (if per-user roles)
    # For now, let's assume roles are global or we just track creator
    # But user asked for "users can create roles", so ownership is good.
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    owner: Mapped["User"] = relationship(back_populates="roles")

    def __repr__(self) -> str:
        return self.name or f"Role({self.id})"
    
    def __str__(self) -> str:
        return self.name or f"Role({self.id})"
