import asyncio
from sqlalchemy import select, delete
from app.core.database import async_session_maker
from app.models.user import User
from app.core.security import get_password_hash

async def reset_admin():
    async with async_session_maker() as session:
        print("Resetting admin user...")
        # Check if admin exists
        result = await session.execute(select(User).where(User.username == "admin"))
        user = result.scalars().first()
        
        if user:
            print("Deleting existing admin user...")
            await session.delete(user)
            await session.commit()
            
        print("Creating new admin user...")
        new_user = User(
            username="admin",
            email="admin@example.com",
            hashed_password=get_password_hash("admin"),
            is_active=True
        )
        session.add(new_user)
        await session.commit()
        print("Admin user created/reset successfully.")
        print("Username: admin")
        print("Password: admin")

if __name__ == "__main__":
    asyncio.run(reset_admin())
