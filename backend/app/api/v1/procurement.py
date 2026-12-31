import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.permissions import require
from app.db.session import get_db
from app.models.procurement import (
    GoodsReceivedNote, PurchaseOrder, PurchaseOrderLine, Supplier,
)
from app.schemas.procurement import (
    GoodsReceivedNoteCreate, GoodsReceivedNoteRead, PurchaseOrderCreate,
    PurchaseOrderRead, SupplierCreate, SupplierRead,
)
from app.services import inventory_service

router = APIRouter(prefix="/procurement", tags=["procurement"])


@router.get("/suppliers", response_model=list[SupplierRead])
async def list_suppliers(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("procurement", "manage")),
):
    return (await db.execute(
        select(Supplier).where(Supplier.property_id == property_id).order_by(Supplier.name)
    )).scalars().all()


@router.post("/suppliers", response_model=SupplierRead, status_code=201)
async def create_supplier(
    payload: SupplierCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("procurement", "manage")),
):
    s = Supplier(**payload.model_dump())
    db.add(s)
    await db.commit()
    await db.refresh(s)
    return s


@router.get("/purchase-orders", response_model=list[PurchaseOrderRead])
async def list_purchase_orders(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("procurement", "manage")),
):
    stmt = (
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.lines))
        .where(PurchaseOrder.property_id == property_id)
        .order_by(PurchaseOrder.created_at.desc())
    )
    return (await db.execute(stmt)).scalars().all()


@router.post("/purchase-orders", response_model=PurchaseOrderRead, status_code=201)
async def create_purchase_order(
    payload: PurchaseOrderCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("procurement", "manage")),
):
    po = PurchaseOrder(
        property_id=payload.property_id,
        supplier_id=payload.supplier_id,
        status="draft",
        order_date=payload.order_date or date.today(),
        expected_date=payload.expected_date,
        created_by=actor.id,
    )
    db.add(po)
    await db.flush()
    for line in payload.lines:
        db.add(PurchaseOrderLine(
            order_id=po.id,
            stock_item_id=line.stock_item_id,
            quantity=line.quantity,
            unit_cost=line.unit_cost,
        ))
    await db.commit()
    stmt = (
        select(PurchaseOrder).options(selectinload(PurchaseOrder.lines))
        .where(PurchaseOrder.id == po.id)
    )
    return (await db.execute(stmt)).scalar_one()


@router.post("/purchase-orders/{po_id}/send", response_model=PurchaseOrderRead)
async def send_purchase_order(
    po_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("procurement", "manage")),
):
    po = (await db.execute(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.lines))
        .where(PurchaseOrder.id == po_id)
    )).scalar_one_or_none()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if po.status != "draft":
        raise HTTPException(
            status_code=409,
            detail=f"Cannot send purchase order in status '{po.status}'",
        )
    po.status = "sent"
    await db.commit()
    return po


@router.get("/goods-received", response_model=list[GoodsReceivedNoteRead])
async def list_grns(
    db: AsyncSession = Depends(get_db),
    _=Depends(require("procurement", "manage")),
):
    return (await db.execute(
        select(GoodsReceivedNote).order_by(GoodsReceivedNote.received_at.desc())
    )).scalars().all()


@router.post("/goods-received", response_model=GoodsReceivedNoteRead, status_code=201)
async def create_grn(
    payload: GoodsReceivedNoteCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("procurement", "manage")),
):
    # Load the PO with lines
    po = (await db.execute(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.lines))
        .where(PurchaseOrder.id == payload.purchase_order_id)
    )).scalar_one_or_none()

    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if po.status in ("received", "closed", "cancelled"):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot receive goods for purchase order in status '{po.status}'",
        )
    if not po.lines:
        raise HTTPException(status_code=409, detail="Purchase order has no lines to receive")

    # Create the GRN record
    grn = GoodsReceivedNote(
        purchase_order_id=po.id,
        store_id=payload.store_id,
        received_by=actor.id,
        received_at=datetime.now(timezone.utc),
        notes=payload.notes,
    )
    db.add(grn)
    await db.flush()  # so grn.id is available

    # Receive each PO line into stock
    for line in po.lines:
        await inventory_service.apply_movement(
            db,
            store_id=payload.store_id,
            stock_item_id=line.stock_item_id,
            movement_type="receipt",
            quantity=line.quantity,
            reference_type="goods_received_note",
            reference_id=grn.id,
            reason=f"GRN for PO {po.id}",
            actor=actor,
        )

    # Mark PO as received
    po.status = "received"

    await db.commit()
    await db.refresh(grn)
    return grn