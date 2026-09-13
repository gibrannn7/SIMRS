"""Authentication and Session Management Endpoints."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.core.security import create_access_token, get_password_hash, verify_password
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    LoginResponse,
    ResetPasswordResponse,
    UserInfo,
)
from app.services.audit_service import record_audit_trail

router = APIRouter(prefix="/auth", tags=["Autentikasi"])


@router.post(
    "/login",
    response_model=LoginResponse,
    summary="Login Staf Rumah Sakit",
)
async def login(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Authenticates staff credentials and issues an 8-hour JWT access token.
    """
    stmt = select(User).where(User.username == payload.username.strip())
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username atau password salah",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akun pengguna dinonaktifkan",
        )

    token = create_access_token(subject=user.id, roles=[user.role])

    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user_info=UserInfo.model_validate(user),
    )


@router.get(
    "/me",
    response_model=UserInfo,
    summary="Profil Pengguna Aktif",
)
async def get_me(
    current_user: User = Depends(get_current_user),
):
    """
    Returns the profile and role information of the currently authenticated staff member.
    """
    return UserInfo.model_validate(current_user)


@router.post(
    "/change-password",
    summary="Ubah Kata Sandi Mandiri",
)
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows authenticated staff to change their own password.
    Requires verification of old password.
    """
    if not verify_password(payload.old_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kata sandi saat ini tidak sesuai",
        )

    if payload.old_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kata sandi baru tidak boleh sama dengan kata sandi saat ini",
        )

    client_ip = request.client.host if request.client else "127.0.0.1"
    current_user.hashed_password = get_password_hash(payload.new_password)

    await record_audit_trail(
        db=db,
        user_id=current_user.id,
        ip_address=client_ip,
        aksi="UBAH_PASSWORD_MANDIRI",
        tabel_terdampak="users",
        record_id=current_user.id,
        payload_before={"user_id": current_user.id, "username": current_user.username},
        payload_after={"status": "password_updated"},
    )
    await db.commit()

    return {"detail": "Kata sandi berhasil diperbarui"}


@router.get(
    "/users",
    response_model=List[UserInfo],
    summary="Daftar Pengguna Staf (Admin)",
)
async def list_users(
    admin_user: User = Depends(require_roles(["ADM", "ROOT"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns all registered staff users for administrative management.
    """
    stmt = select(User).order_by(User.role.asc(), User.username.asc())
    result = await db.execute(stmt)
    users = result.scalars().all()
    return [UserInfo.model_validate(u) for u in users]


@router.post(
    "/reset-password/{user_id}",
    response_model=ResetPasswordResponse,
    summary="Reset Kata Sandi Pengguna (Admin)",
)
async def reset_password(
    user_id: int,
    request: Request,
    admin_user: User = Depends(require_roles(["ADM", "ROOT"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows ADM or ROOT administrators to reset a staff user's password to the default standard (Ibunda2026!).
    """
    target_user = await db.get(User, user_id)
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pengguna dengan ID {user_id} tidak ditemukan",
        )

    default_pass = "Ibunda2026!"
    target_user.hashed_password = get_password_hash(default_pass)

    client_ip = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=admin_user.id,
        ip_address=client_ip,
        aksi="RESET_PASSWORD_ADMIN",
        tabel_terdampak="users",
        record_id=target_user.id,
        payload_before={"target_user_id": target_user.id, "target_username": target_user.username},
        payload_after={"reset_by": admin_user.username, "temporary_password_set": True},
    )
    await db.commit()

    return ResetPasswordResponse(
        message="Kata sandi berhasil direset ke standar rumah sakit",
        user_id=target_user.id,
        username=target_user.username,
        temporary_password=default_pass,
    )

