"""Add confidence fields to messages

Revision ID: 002_confidence
Revises: 001_initial
Create Date: 2026-04-06 00:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "002_confidence"
down_revision: str | None = "001_initial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("messages", sa.Column("confidence_score", sa.Float(), nullable=True))
    op.add_column("messages", sa.Column("confidence_level", sa.String(), nullable=True))
    op.add_column("messages", sa.Column("verified_citations", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("messages", "verified_citations")
    op.drop_column("messages", "confidence_level")
    op.drop_column("messages", "confidence_score")
