import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class StockItem(Base):
    __tablename__ = "stock_items"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    property_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)  # g, ml, piece, etc.
    reorder_level: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_bar_item: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    bottle_size_ml: Mapped[int | None] = mapped_column(Integer, nullable=True)
    pour_size_ml: Mapped[int | None] = mapped_column(Integer, nullable=True)
    shelf_life_days: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Recipe(Base):
    __tablename__ = "recipes"
    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    menu_item_id = mapped_column(UUID(as_uuid=True), ForeignKey("menu_items.id"), nullable=False, unique=True)
    is_active = mapped_column(Boolean, nullable=False, default=True)

    # Relationship lives HERE on Recipe
    lines = relationship("RecipeLine", back_populates="recipe", cascade="all, delete-orphan")


class RecipeLine(Base):
    __tablename__ = "recipe_lines"
    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    recipe_id = mapped_column(UUID(as_uuid=True), ForeignKey("recipes.id"), nullable=False)
    stock_item_id = mapped_column(UUID(as_uuid=True), ForeignKey("stock_items.id"), nullable=False)
    quantity = mapped_column(Numeric(12, 3), nullable=False)

    # Relationship lives HERE on RecipeLine — named "recipe", NOT "lines"
    recipe = relationship("Recipe", back_populates="lines")
    
class StockMovement(Base):
    """Immutable ledger. Balance is computed from SUM of movements, never stored mutably."""
    __tablename__ = "stock_movements"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    store_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stores.id"), nullable=False)
    stock_item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stock_items.id"), nullable=False)
    unit_cost = mapped_column(Numeric(12, 2), nullable=True)
    movement_type: Mapped[str] = mapped_column(String(20), nullable=False)
    # receive | issue | transfer_out | transfer_in | adjustment | waste | sale_deduction
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    # positive for inflow, negative for outflow
    reference_type: Mapped[str | None] = mapped_column(String(30), nullable=True)
    reference_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class StockBalance(Base):
    """Materialized current balance per (store, item). Updated in the same transaction
    as the movement. Reconciled against SUM(stock_movements) nightly."""
    __tablename__ = "stock_balances"

    store_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stores.id"), primary_key=True)
    stock_item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stock_items.id"), primary_key=True)
    quantity: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal("0"))

class StockCount(Base):
    __tablename__ = "stock_counts"
    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    store_id = mapped_column(UUID(as_uuid=True), ForeignKey("stores.id"), nullable=False)
    counted_by = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    counted_at = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    status = mapped_column(String(20), nullable=False, default="draft")  # draft | posted
    notes = mapped_column(Text, nullable=True)

    lines = relationship("StockCountLine", back_populates="count", cascade="all, delete-orphan")


class StockCountLine(Base):
    __tablename__ = "stock_count_lines"
    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    count_id = mapped_column(UUID(as_uuid=True), ForeignKey("stock_counts.id"), nullable=False)
    stock_item_id = mapped_column(UUID(as_uuid=True), ForeignKey("stock_items.id"), nullable=False)
    system_quantity = mapped_column(Numeric(12, 3), nullable=False)
    counted_quantity = mapped_column(Numeric(12, 3), nullable=False)
    variance = mapped_column(Numeric(12, 3), nullable=False)  # counted - system
    unit_cost = mapped_column(Numeric(12, 2), nullable=False, default=0)  # valuation at count time

    count = relationship("StockCount", back_populates="lines")