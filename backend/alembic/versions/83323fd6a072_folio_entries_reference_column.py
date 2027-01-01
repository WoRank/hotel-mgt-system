"""folio_entries reference column

Revision ID: 83323fd6a072
Revises: b54012e27e98
Create Date: 2027-01-01 00:41:48.508606

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '83323fd6a072'
down_revision: Union[str, None] = 'b54012e27e98'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass