"""folio_entries reference column

Revision ID: 609eae41fc31
Revises: cc8cb7c1b366
Create Date: 2027-01-01 00:50:39.873378

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '609eae41fc31'
down_revision: Union[str, None] = 'cc8cb7c1b366'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('folio_entries', sa.Column('reference', sa.String(length=100), nullable=True))


def downgrade() -> None:
    op.drop_column('folio_entries', 'reference')