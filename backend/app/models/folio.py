import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship, mapped_column

from app.db.base import Base


class Folio(Base):
    __tablename__ = "folios"

    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reservation_id = mapped_column(
        UUID(as_uuid=True), ForeignKey("reservations.id"), nullable=False, unique=True
    )
    guest_id = mapped_column(UUID(as_uuid=True), ForeignKey("guests.id"), nullable=False)
    status = mapped_column(String(20), nullable=False, default="open")  # open | closed
    balance = mapped_column(Numeric(12, 2), nullable=False, default=0)
    opened_at = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    closed_at = mapped_column(DateTime(timezone=True), nullable=True)

    reservation = relationship("Reservation", back_populates="folio")
    entries = relationship(
        "FolioEntry", back_populates="folio", cascade="all, delete-orphan"
    )

class FolioEntry(Base):
    __tablename__ = "folio_entries"

    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    folio_id = mapped_column(UUID(as_uuid=True), ForeignKey("folios.id"), nullable=False)
    entry_type = mapped_column(String(20), nullable=False)       # charge | payment
    description = mapped_column(String(200), nullable=False)
    amount = mapped_column(Numeric(12, 2), nullable=False)
    reference = mapped_column(String(100), nullable=True)        # <-- NEW: txn code / auth code
    reference_type = mapped_column(String(30), nullable=True)
    reference_id = mapped_column(UUID(as_uuid=True), nullable=True)
    posted_by = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    posted_at = mapped_column(DateTime(timezone=True), nullable=False,
                              default=lambda: datetime.now(timezone.utc))

    folio = relationship("Folio", back_populates="entries")