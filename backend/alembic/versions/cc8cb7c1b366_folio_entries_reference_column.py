"""folio_entries reference column

Revision ID: cc8cb7c1b366
Revises: 83323fd6a072
Create Date: 2027-01-01 00:42:30.680362

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'cc8cb7c1b366'
down_revision: Union[str, None] = '83323fd6a072'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass