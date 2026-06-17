"""
数据库连接配置
"""
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings


class Base(DeclarativeBase):
    """SQLAlchemy 声明式基类"""
    pass


# 异步数据库引擎
engine = create_async_engine(
    settings.resolved_database_url,
    echo=False,
    pool_pre_ping=True,
)

# 异步 Session 工厂
async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncSession:
    """获取数据库会话 (依赖注入)"""
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()
