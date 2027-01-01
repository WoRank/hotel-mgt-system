import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.schemas.reports import (
    AdrReport, DailyRevenueReport, InventoryValuationReport,
    OccupancyReport, OutletSalesReport, RevParReport,
)

from app.schemas.reports import (
    BalanceSheetReport,
    DepartmentalPLReport,
    FinancialRatiosReport,
    IncomeStatementReport,
    TrialBalanceRow,
)

from app.services import report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/occupancy", response_model=OccupancyReport)
async def occupancy(
    property_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.occupancy(db, property_id, date_from, date_to)


@router.get("/adr", response_model=AdrReport)
async def adr(
    property_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.adr(db, property_id, date_from, date_to)


@router.get("/revpar", response_model=RevParReport)
async def revpar(
    property_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.revpar(db, property_id, date_from, date_to)


@router.get("/outlet-sales", response_model=OutletSalesReport)
async def outlet_sales(
    outlet_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.outlet_sales(db, outlet_id, date_from, date_to)


@router.get("/daily-revenue", response_model=DailyRevenueReport)
async def daily_revenue(
    property_id: uuid.UUID,
    target_date: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.daily_revenue(db, property_id, target_date)


@router.get("/inventory-valuation", response_model=InventoryValuationReport)
async def inventory_valuation(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.inventory_valuation(db, store_id)



@router.get("/trial-balance", response_model=list[TrialBalanceRow])
async def trial_balance(
    property_id: uuid.UUID,
    as_of: date = Query(default_factory=date.today),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.trial_balance(db, property_id, as_of)


@router.get("/income-statement", response_model=IncomeStatementReport)
async def income_statement(
    property_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.income_statement(db, property_id, date_from, date_to)


@router.get("/balance-sheet", response_model=BalanceSheetReport)
async def balance_sheet(
    property_id: uuid.UUID,
    as_of: date = Query(default_factory=date.today),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.balance_sheet(db, property_id, as_of)


@router.get("/departmental-pl", response_model=DepartmentalPLReport)
async def departmental_pl(
    property_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.departmental_pl(db, property_id, date_from, date_to)


@router.get("/financial-ratios", response_model=FinancialRatiosReport)
async def financial_ratios(
    property_id: uuid.UUID,
    date_from: date = Query(...),
    date_to: date = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("audit", "read")),
):
    return await report_service.financial_ratios(db, property_id, date_from, date_to)