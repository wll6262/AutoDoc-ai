from datetime import timedelta
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.api import deps
from app.core import security
from app.core.config import settings
from app.models.user import User
from app.schemas.user import UserCreate, User as UserSchema
from app.schemas.token import Token
from app.schemas.user_update import UserUpdatePassword, UserUpdateUsername

router = APIRouter()

@router.post("/login/access-token", response_model=Token)
async def login_access_token(
    db: AsyncSession = Depends(deps.get_db),
    form_data: OAuth2PasswordRequestForm = Depends()
) -> Any:
    # 查找用户
    print(f"DEBUG LOGIN: Attempting login for username='{form_data.username}'")
    result = await db.execute(select(User).where(User.username == form_data.username))
    user = result.scalars().first()
    
    if user:
        print(f"DEBUG LOGIN: User found. ID={user.id}, Hash prefix={user.hashed_password[:10]}...")
        is_valid = security.verify_password(form_data.password, user.hashed_password)
        print(f"DEBUG LOGIN: Password verification result: {is_valid}")
    else:
        print("DEBUG LOGIN: User NOT found in database.")

    # 验证密码
    if not user or not security.verify_password(form_data.password, user.hashed_password):
        print("DEBUG LOGIN: Login failed - returning 400")
        raise HTTPException(status_code=400, detail="Incorrect username or password")
    if not user.is_active:
        print("DEBUG LOGIN: User inactive")
        raise HTTPException(status_code=400, detail="Inactive user")
        
    access_token_expires = timedelta(minutes=settings.access_token_expire_minutes)
    return {
        "access_token": security.create_access_token(
            subject=user.id, expires_delta=access_token_expires
        ),
        "token_type": "bearer",
    }

@router.post("/register", response_model=UserSchema)
async def register(
    *,
    db: AsyncSession = Depends(deps.get_db),
    user_in: UserCreate,
) -> Any:
    try:
        # 检查 Username
        result = await db.execute(select(User).where(User.username == user_in.username))
        if result.scalars().first():
            raise HTTPException(
                status_code=400,
                detail="The user with this username already exists in the system.",
            )
        # 检查 Email
        result = await db.execute(select(User).where(User.email == user_in.email))
        if result.scalars().first():
            raise HTTPException(
                status_code=400,
                detail="The user with this email already exists in the system.",
            )
            
        hashed_pw = security.get_password_hash(user_in.password)
        
        user = User(
            username=user_in.username,
            email=user_in.email,
            hashed_password=hashed_pw,
            is_active=True,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        return user
    except Exception as e:
        import traceback
        with open("auth_error.log", "w") as f:
            f.write(traceback.format_exc())
        traceback.print_exc()
        raise e

@router.get("/me", response_model=UserSchema)
async def get_current_user_info(
    current_user: User = Depends(deps.get_current_user)
) -> Any:
    """
    Get current authenticated user info.
    Used by frontend to validate token on initial load.
    """
    return current_user

@router.put("/update-password", response_model=Any)
async def update_password(
    *,
    db: AsyncSession = Depends(deps.get_db),
    password_in: UserUpdatePassword,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Update own password.
    """
    if not security.verify_password(password_in.old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Incorrect old password")
    
    if password_in.old_password == password_in.new_password:
         raise HTTPException(status_code=400, detail="New password cannot be the same as old password")

    hashed_password = security.get_password_hash(password_in.new_password)
    current_user.hashed_password = hashed_password
    db.add(current_user)
    await db.commit()
    
    return {"message": "Password updated successfully"}

@router.put("/update-username", response_model=UserSchema)
async def update_username(
    *,
    db: AsyncSession = Depends(deps.get_db),
    username_in: UserUpdateUsername,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    Update own username.
    """
    # check if username exists
    result = await db.execute(select(User).where(User.username == username_in.new_username))
    existing_user = result.scalars().first()
    if existing_user and existing_user.id != current_user.id:
        raise HTTPException(
            status_code=400,
            detail="The user with this username already exists.",
        )
        
    current_user.username = username_in.new_username
    db.add(current_user)
    await db.commit()
    await db.refresh(current_user)
    
    return current_user

