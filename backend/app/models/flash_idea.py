from datetime import datetime
from typing import Optional
from sqlalchemy import String, ForeignKey, DateTime, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class FlashIdea(Base):
    """闪念胶囊数据模型"""
    __tablename__ = "flash_ideas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)  # 念头内容
    color: Mapped[str] = mapped_column(String(20), default="blue")  # 颜色标签: blue/purple/pink/gold
    expanded_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # AI 扩充后的内容
    
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    user: Mapped["User"] = relationship(back_populates="flash_ideas")
