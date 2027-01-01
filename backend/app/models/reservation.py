import uuid
from datetime import datetime, timezone

from sqlalchemy import Date, DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship, mapped_column

from app.db.base import Base


class Reservation(Base):
    __tablename__ = "reservations"

    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    guest_id = mapped_column(UUID(as_uuid=True), ForeignKey("guests.id"), nullable=False)
    property_id = mapped_column(UUID(as_uuid=True), ForeignKey("properties.id"), nullable=False)

    check_in_date = mapped_column(Date, nullable=False)
    check_out_date = mapped_column(Date, nullable=False)

    # Lifecycle status: pending | confirmed | checked_in | checked_out | cancelled | no_show
    status = mapped_column(String(20), nullable=False, default="pending")

    total_amount = mapped_column(Numeric(12, 2), nullable=False, default=0)
    deposit_amount = mapped_column(Numeric(12, 2), nullable=False, default=0)
    deposit_paid_at = mapped_column(DateTime(timezone=True), nullable=True)

    cancelled_at = mapped_column(DateTime(timezone=True), nullable=True)
    cancellation_reason = mapped_column(Text, nullable=True)
    cancellation_fee = mapped_column(Numeric(12, 2), nullable=False, default=0)
    no_show_at = mapped_column(DateTime(timezone=True), nullable=True)

    checked_in_at = mapped_column(DateTime(timezone=True), nullable=True)
    checked_out_at = mapped_column(DateTime(timezone=True), nullable=True)

    created_by = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    created_at = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    rooms = relationship(
        "ReservationRoom", back_populates="reservation",
        cascade="all, delete-orphan",
    )
    folio = relationship(
        "Folio", back_populates="reservation",
        uselist=False, cascade="all, delete-orphan",
    )


class ReservationRoom(Base):
    __tablename__ = "reservation_rooms"

    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reservation_id = mapped_column(
        UUID(as_uuid=True), ForeignKey("reservations.id"), nullable=False
    )
    room_id = mapped_column(UUID(as_uuid=True), ForeignKey("rooms.id"), nullable=False)
    rate = mapped_column(Numeric(12, 2), nullable=False)

    reservation = relationship("Reservation", back_populates="rooms")
    room = relationship("Room")
