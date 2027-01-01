import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.accounting import Account
from app.models.accounting_ar_ap import ArInvoice, ApBill
from app.schemas.accounting import (
    AccountCreate, AccountRead, ArInvoiceCreate, ArInvoiceRead,
    ApBillCreate, ApBillRead, JournalPost, TrialBalanceRow,
    IncomeStatement,
)
from app.services import accounting_service, night_audit_service

router = APIRouter(prefix="/accounting", tags=["accounting"])


@router.get("/accounts", response_model=list[AccountRead])
async def list_accounts(
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return (await db.execute(select(Account).order_by(Account.code))).scalars().all()


@router.post("/accounts", response_model=AccountRead, status_code=201)
async def create_account(
    payload: AccountCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    acc = Account(**payload.model_dump())
    db.add(acc)
    await db.commit()
    await db.refresh(acc)
    return acc


@router.post("/journals", status_code=201)
async def post_journal(
    payload: JournalPost,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("audit", "read")),
):
    return await accounting_service.post_journal(
        db,
        entry_date=payload.entry_date,
        description=payload.description,
        lines=[l.model_dump() for l in payload.lines],
        reference_type=payload.reference_type,
        reference_id=payload.reference_id,
        actor=actor,
    )


@router.get("/trial-balance", response_model=list[TrialBalanceRow])
async def trial_balance(
    property_id: uuid.UUID,
    as_of: date = Query(default_factory=date.today),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await accounting_service.trial_balance(db, property_id, as_of)


@router.get("/income-statement", response_model=IncomeStatement)
async def income_statement(
    property_id: uuid.UUID,
    date_from: date,
    date_to: date,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await accounting_service.income_statement(db, property_id, date_from, date_to)


@router.post("/night-audit")
async def night_audit(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("audit", "read")),
):
    return await night_audit_service.run_night_audit(db, property_id, actor=actor)


# ---- AR ----

@router.get("/ar/invoices", response_model=list[ArInvoiceRead])
async def list_ar(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return (await db.execute(
        select(ArInvoice).where(ArInvoice.property_id == property_id)
        .order_by(ArInvoice.invoice_date.desc())
    )).scalars().all()


@router.post("/ar/invoices", response_model=ArInvoiceRead, status_code=201)
async def create_ar(
    payload: ArInvoiceCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    inv = ArInvoice(**payload.model_dump())
    db.add(inv)
    await db.commit()
    await db.refresh(inv)
    return inv


# ---- AP ----

@router.get("/ap/bills", response_model=list[ApBillRead])
async def list_ap(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return (await db.execute(
        select(ApBill).where(ApBill.property_id == property_id)
        .order_by(ApBill.bill_date.desc())
    )).scalars().all()


@router.post("/ap/bills", response_model=ApBillRead, status_code=201)
async def create_ap(
    payload: ApBillCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    bill = ApBill(**payload.model_dump())
    db.add(bill)
    await db.commit()
    await db.refresh(bill)
    return bill