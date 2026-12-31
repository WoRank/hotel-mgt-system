"""Immutable audit event writer. Called inside the same DB transaction as the
business mutation so the audit record and the change commit atomically."""

import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditEvent


async def write_audit(
    db: AsyncSession,
    *,
    user_id: uuid.UUID | None,
    role: str | None,
    action: str,
    resource_type: str,
    resource_id: str | None,
    before: dict | None = None,
    after: dict | None = None,
    reason: str | None = None,
) -> None:
    db.add(
        AuditEvent(
            occurred_at=datetime.now(timezone.utc),
            user_id=user_id,
            role_at_time=role,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            before_state=before,
            after_state=after,
            reason=reason,
        )
    )