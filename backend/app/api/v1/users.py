import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.permissions import require
from app.core.security import hash_password
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import PasswordReset, UserCreate, UserRead, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])

VALID_ROLES = {
    "super_admin", "general_manager", "front_desk", "reception_supervisor",
    "cashier", "storekeeper", "accountant", "auditor", "housekeeping",
}


@router.get("", response_model=list[UserRead])
async def list_users(
    db: AsyncSession = Depends(get_db),
    _=Depends(require("user", "manage")),
):
    return (await db.execute(select(User).order_by(User.email))).scalars().all()


@router.post("", response_model=UserRead, status_code=201)
async def create_user(
    payload: UserCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("user", "manage")),
):
    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=422, detail=f"Invalid role: {payload.role}")

    dup = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="user.create", resource_type="user",
        resource_id=str(user.id),
        after={"email": user.email, "role": user.role},
    )
    return user


@router.patch("/{user_id}", response_model=UserRead)
async def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("user", "manage")),
):
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    data = payload.model_dump(exclude_unset=True)
    if "role" in data and data["role"] not in VALID_ROLES:
        raise HTTPException(status_code=422, detail=f"Invalid role: {data['role']}")

    before = {"role": user.role, "is_active": user.is_active}
    for field, value in data.items():
        setattr(user, field, value)
    await db.commit()
    await db.refresh(user)

    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="user.update", resource_type="user",
        resource_id=str(user.id),
        before=before,
        after={"role": user.role, "is_active": user.is_active},
    )
    return user


@router.post("/{user_id}/reset-password")
async def reset_password(
    user_id: uuid.UUID,
    payload: PasswordReset,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("user", "manage")),
):
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.hashed_password = hash_password(payload.new_password)
    await db.commit()

    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="user.reset_password", resource_type="user",
        resource_id=str(user.id),
    )
    return {"detail": "Password reset"}