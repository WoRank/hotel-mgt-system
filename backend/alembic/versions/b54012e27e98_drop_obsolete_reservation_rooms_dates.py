"""drop obsolete reservation_rooms dates

Revision ID: b54012e27e98
Revises: cbabeedb61d6
Create Date: 2026-12-31 22:51:40.519773

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b54012e27e98'
down_revision: Union[str, None] = 'cbabeedb61d6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column('reservation_rooms', 'check_in_date')
    op.drop_column('reservation_rooms', 'check_out_date')


def downgrade() -> None:
    op.add_column('reservation_rooms', sa.Column('check_in_date', sa.Date(), nullable=True))
    op.add_column('reservation_rooms', sa.Column('check_out_date', sa.Date(), nullable=True))