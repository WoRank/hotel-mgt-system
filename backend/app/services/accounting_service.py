import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.accounting import Account, JournalEntry, JournalLine
from app.models.accounting_ar_ap import BusinessDate


async def get_account(db: AsyncSession, code: str) -> Account:
    acc = (await db.execute(select(Account).where(Account.code == code))).scalar_one_or_none()
    if not acc:
        raise DomainError(f"Account '{code}' not found", status_code=404)
    return acc


async def post_journal(
    db: AsyncSession,
    *,
    entry_date: date,
    description: str,
    lines: list[dict],
    reference_type: str | None = None,
    reference_id: uuid.UUID | None = None,
    actor,
) -> JournalEntry:
    """Post a balanced double-entry journal.

    lines: [{"account_code": "4000", "debit": Decimal("100"), "credit": Decimal("0"), "department": "rooms"}]
    """
    total_debit = sum(Decimal(str(l.get("debit", 0))) for l in lines)
    total_credit = sum(Decimal(str(l.get("credit", 0))) for l in lines)
    if total_debit != total_credit:
        raise DomainError(
            f"Journal not balanced: debit {total_debit} != credit {total_credit}",
            status_code=400,
        )

    entry = JournalEntry(
        entry_date=entry_date,
        description=description,
        reference_type=reference_type,
        reference_id=reference_id,
        status="posted",
        created_by=actor.id,
        posted_at=datetime.now(timezone.utc),
    )
    db.add(entry)
    await db.flush()

    for line in lines:
        acc = await get_account(db, line["account_code"])
        db.add(JournalLine(
            entry_id=entry.id,
            account_id=acc.id,
            debit=Decimal(str(line.get("debit", 0))),
            credit=Decimal(str(line.get("credit", 0))),
            department=line.get("department"),
        ))

    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="gl.post", resource_type="journal_entry",
        resource_id=str(entry.id),
        after={"description": description, "debit": str(total_debit)},
    )
    await db.commit()
    await db.refresh(entry)
    return entry


async def trial_balance(db: AsyncSession, property_id: uuid.UUID, as_of: date) -> list[dict]:
    """Sum debits and credits per account up to as_of."""
    rows = (
        await db.execute(
            select(
                Account.code, Account.name, Account.type,
                func.coalesce(func.sum(JournalLine.debit), 0).label("debit"),
                func.coalesce(func.sum(JournalLine.credit), 0).label("credit"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(JournalEntry.entry_date <= as_of, JournalEntry.status == "posted")
            .group_by(Account.code, Account.name, Account.type)
            .order_by(Account.code)
        )
    ).all()
    out = []
    total_dr = Decimal("0")
    total_cr = Decimal("0")
    for code, name, typ, debit, credit in rows:
        dr = Decimal(str(debit))
        cr = Decimal(str(credit))
        total_dr += dr
        total_cr += cr
        out.append({
            "code": code, "name": name, "type": typ,
            "debit": dr, "credit": cr, "balance": dr - cr,
        })
    return out


async def income_statement(db: AsyncSession, property_id: uuid.UUID, date_from: date, date_to: date) -> dict:
    """Revenue − Expense = Net Income for the period."""
    rows = (
        await db.execute(
            select(
                Account.type,
                func.coalesce(func.sum(JournalLine.debit), 0).label("debit"),
                func.coalesce(func.sum(JournalLine.credit), 0).label("credit"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(
                JournalEntry.entry_date >= date_from,
                JournalEntry.entry_date <= date_to,
                JournalEntry.status == "posted",
                Account.type.in_(["revenue", "expense"]),
            )
            .group_by(Account.type)
        )
    ).all()
    revenue = Decimal("0")
    expense = Decimal("0")
    for typ, debit, credit in rows:
        dr, cr = Decimal(str(debit)), Decimal(str(credit))
        if typ == "revenue":
            revenue += cr - dr  # revenue is credit-normal
        else:
            expense += dr - cr  # expense is debit-normal
    return {"revenue": revenue, "expense": expense, "net_income": revenue - expense}


async def get_or_create_business_date(db: AsyncSession, property_id: uuid.UUID) -> BusinessDate:
    bd = (
        await db.execute(
            select(BusinessDate)
            .where(BusinessDate.property_id == property_id, BusinessDate.status == "open")
            .order_by(BusinessDate.business_date.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if not bd:
        bd = BusinessDate(property_id=property_id, business_date=date.today(), status="open")
        db.add(bd)
        await db.commit()
        await db.refresh(bd)
    return bd