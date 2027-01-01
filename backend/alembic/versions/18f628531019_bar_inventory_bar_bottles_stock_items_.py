"""bar inventory: bar_bottles + stock_items bar fields

Revision ID: 18f628531019
Revises: bf96bd6d8aca
Create Date: 2027-01-01 14:16:22.106211

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '18f628531019'
down_revision: Union[str, None] = 'bf96bd6d8aca'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'bar_bottles',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('stock_item_id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='open'),
        sa.Column('initial_ml', sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column('remaining_ml', sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column('opened_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('closed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('closed_by', sa.UUID(), nullable=True),
        sa.Column('discard_reason', sa.String(length=30), nullable=True),
        sa.ForeignKeyConstraint(['closed_by'], ['users.id'], name='fk_bar_bottles_closed_by'),
        sa.ForeignKeyConstraint(['stock_item_id'], ['stock_items.id'], name='fk_bar_bottles_stock_item_id'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], name='fk_bar_bottles_store_id'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.add_column('stock_items', sa.Column('is_bar_item', sa.Boolean(), nullable=False, server_default='false'))
    op.add_column('stock_items', sa.Column('bottle_size_ml', sa.Integer(), nullable=True))
    op.add_column('stock_items', sa.Column('pour_size_ml', sa.Integer(), nullable=True))
    op.add_column('stock_items', sa.Column('shelf_life_days', sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column('stock_items', 'shelf_life_days')
    op.drop_column('stock_items', 'pour_size_ml')
    op.drop_column('stock_items', 'bottle_size_ml')
    op.drop_column('stock_items', 'is_bar_item')
    op.drop_table('bar_bottles')