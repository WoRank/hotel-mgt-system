"""reservation lifecycle columns + folio

Revision ID: cbabeedb61d6
Revises: f2754e541450
Create Date: 2026-12-31 22:32:36.525318

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'cbabeedb61d6'
down_revision: Union[str, None] = 'f2754e541450'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ---- Folio tables ----
    op.create_table(
        'folios',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('reservation_id', sa.UUID(), nullable=False),
        sa.Column('guest_id', sa.UUID(), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='open'),
        sa.Column('balance', sa.Numeric(precision=12, scale=2), nullable=False, server_default='0'),
        sa.Column('opened_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('closed_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['guest_id'], ['guests.id'], name='fk_folios_guest_id'),
        sa.ForeignKeyConstraint(['reservation_id'], ['reservations.id'], name='fk_folios_reservation_id'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('reservation_id', name='uq_folios_reservation_id'),
    )
    op.create_table(
        'folio_entries',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('folio_id', sa.UUID(), nullable=False),
        sa.Column('entry_type', sa.String(length=20), nullable=False),
        sa.Column('description', sa.String(length=200), nullable=False),
        sa.Column('amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('reference_type', sa.String(length=30), nullable=True),
        sa.Column('reference_id', sa.UUID(), nullable=True),
        sa.Column('posted_by', sa.UUID(), nullable=False),
        sa.Column('posted_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['folio_id'], ['folios.id'], name='fk_folio_entries_folio_id'),
        sa.ForeignKeyConstraint(['posted_by'], ['users.id'], name='fk_folio_entries_posted_by'),
        sa.PrimaryKeyConstraint('id'),
    )

    # ---- Reservation lifecycle columns ----
    op.add_column('reservations', sa.Column('deposit_amount', sa.Numeric(precision=12, scale=2), nullable=False, server_default='0'))
    op.add_column('reservations', sa.Column('deposit_paid_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('reservations', sa.Column('cancelled_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('reservations', sa.Column('cancellation_reason', sa.Text(), nullable=True))
    op.add_column('reservations', sa.Column('cancellation_fee', sa.Numeric(precision=12, scale=2), nullable=False, server_default='0'))
    op.add_column('reservations', sa.Column('no_show_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('reservations', sa.Column('checked_in_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('reservations', sa.Column('checked_out_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('reservations', sa.Column('created_by', sa.UUID(), nullable=True))

    # Backfill created_by for any existing rows using the first super_admin
    op.execute(
        "UPDATE reservations SET created_by = "
        "(SELECT id FROM users WHERE role = 'super_admin' LIMIT 1) "
        "WHERE created_by IS NULL"
    )

    # Add FKs with explicit names
    op.create_foreign_key(
        'fk_reservations_property_id', 'reservations', 'properties',
        ['property_id'], ['id'],
    )
    op.create_foreign_key(
        'fk_reservations_created_by', 'reservations', 'users',
        ['created_by'], ['id'],
    )

    # ---- Room housekeeping status ----
    op.add_column('rooms', sa.Column('housekeeping_status', sa.String(length=20), nullable=False, server_default='clean'))


def downgrade() -> None:
    op.drop_column('rooms', 'housekeeping_status')
    op.drop_constraint('fk_reservations_created_by', 'reservations', type_='foreignkey')
    op.drop_constraint('fk_reservations_property_id', 'reservations', type_='foreignkey')
    op.drop_column('reservations', 'created_by')
    op.drop_column('reservations', 'checked_out_at')
    op.drop_column('reservations', 'checked_in_at')
    op.drop_column('reservations', 'no_show_at')
    op.drop_column('reservations', 'cancellation_fee')
    op.drop_column('reservations', 'cancellation_reason')
    op.drop_column('reservations', 'cancelled_at')
    op.drop_column('reservations', 'deposit_paid_at')
    op.drop_column('reservations', 'deposit_amount')
    op.drop_table('folio_entries')
    op.drop_table('folios')