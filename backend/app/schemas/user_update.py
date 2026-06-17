from pydantic import BaseModel, Field, EmailStr

class UserUpdatePassword(BaseModel):
    old_password: str = Field(..., min_length=1, description="Current password for verification")
    new_password: str = Field(..., min_length=6, description="New password")

class UserUpdateUsername(BaseModel):
    new_username: str = Field(..., min_length=3, max_length=50, description="New username")

class UserUpdateProfile(BaseModel):
    # Future extensibility
    pass
