import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import mapped_column

from app.db.base import Base


class HousekeepingRecord(Base):
    """Audit trail of every housekeeping status change."""
    __tablename__ = "housekeeping_records"

    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    room_id = mapped_column(UUID(as_uuid=True), ForeignKey("rooms.id"), nullable=False)
    from_status = mapped_column(String(20), nullable=False)
    to_status = mapped_column(String(20), nullable=False)
    changed_by = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    notes = mapped_column(Text, nullable=True)
    changed_at = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )