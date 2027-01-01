"""Casbin-style RBAC policy. Policies are defined in code for Phase 1;
move to a CSV/DB-backed adapter when the admin UI is built."""

from enum import StrEnum

from fastapi import Depends, HTTPException, status

from app.api.deps import get_current_user


class Role(StrEnum):
    SUPER_ADMIN = "super_admin"
    GENERAL_MANAGER = "general_manager"
    FRONT_DESK = "front_desk"
    RECEPTION_SUPERVISOR = "reception_supervisor"
    CASHIER = "cashier"
    STOREKEEPER = "storekeeper"
    ACCOUNTANT = "accountant"
    AUDITOR = "auditor"
    HOUSEKEEPING = "housekeeping"


# resource:action -> set of roles allowed
POLICY: dict[str, set[Role]] = {
    "user:manage": {Role.SUPER_ADMIN},
    "property:manage": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER},
    "room:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                  Role.RECEPTION_SUPERVISOR, Role.HOUSEKEEPING},
    "room:manage": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER},
    "guest:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                   Role.RECEPTION_SUPERVISOR},
    "guest:manage": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                     Role.RECEPTION_SUPERVISOR},
    "reservation:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                         Role.RECEPTION_SUPERVISOR},
    "reservation:create": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                           Role.RECEPTION_SUPERVISOR},
    "reservation:cancel": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                           Role.RECEPTION_SUPERVISOR},
    "checkin:execute": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                        Role.RECEPTION_SUPERVISOR},
    "checkout:execute": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.FRONT_DESK,
                         Role.RECEPTION_SUPERVISOR},
    "audit:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.AUDITOR},
    "pos:sale": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.CASHIER},
    "pos:void": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.RECEPTION_SUPERVISOR},
    "inventory:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.STOREKEEPER},
    "inventory:manage": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.STOREKEEPER},
    "procurement:manage": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.STOREKEEPER},
    "housekeeping:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.HOUSEKEEPING, Role.FRONT_DESK, Role.RECEPTION_SUPERVISOR},
    "housekeeping:manage": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.HOUSEKEEPING},
    "audit:read": {Role.SUPER_ADMIN, Role.GENERAL_MANAGER, Role.AUDITOR},
    "user:manage": {Role.SUPER_ADMIN},
}


def require(resource: str, action: str):
    """FastAPI dependency factory. Returns a dependency that checks
    whether the current user's role is allowed to perform `resource:action`."""

    async def _checker(user=Depends(get_current_user)):
        key = f"{resource}:{action}"
        allowed = POLICY.get(key, set())
        if user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' cannot perform '{key}'",
            )
        return user

    return _checker