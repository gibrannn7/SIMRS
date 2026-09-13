"""Authentication Pydantic v2 schemas."""

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, description="Username akun staf rumah sakit")
    password: str = Field(..., min_length=6, description="Password akun staf")


class UserInfo(BaseModel):
    id: int
    username: str
    nama_lengkap: str
    role: str

    model_config = ConfigDict(from_attributes=True)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_info: UserInfo


class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., min_length=6, description="Kata sandi saat ini")
    new_password: str = Field(..., min_length=6, description="Kata sandi baru")


class ResetPasswordResponse(BaseModel):
    message: str
    user_id: int
    username: str
    temporary_password: str

