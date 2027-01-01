import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class BarBottle(Base):
    """An opened bottle — the third inventory state between sealed and used."""
    __tablename__ = "bar_bottles"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    stock_item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stock_items.id"), nullable=False
    )
    store_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stores.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), default="open", nullable=False)
    # open | finished | discarded

    initial_ml: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    remaining_ml: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)

    opened_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    closed_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    discard_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)