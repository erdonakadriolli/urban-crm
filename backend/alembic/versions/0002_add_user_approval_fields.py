"""Add user approval workflow fields

Revision ID: 0002_add_user_approval_fields
Revises: 0001_initial_schema
Create Date: 2026-12-29 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_add_user_approval_fields"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "status",
            sa.String(length=30),
            nullable=False,
            server_default="active",
        ),
    )
    op.add_column(
        "users",
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("approved_by_id", sa.Integer(), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "must_change_password",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.create_index("ix_users_status", "users", ["status"])
    op.create_index("ix_users_approved_by_id", "users", ["approved_by_id"])
    op.create_foreign_key(
        "fk_users_approved_by_id_users",
        "users",
        "users",
        ["approved_by_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Preserve existing active/inactive accounts accurately without marking anyone pending
    op.execute(
        "UPDATE users SET status = 'suspended' WHERE is_active = false"
    )
    op.execute(
        "UPDATE users SET status = 'active' WHERE is_active = true"
    )


def downgrade() -> None:
    op.drop_constraint("fk_users_approved_by_id_users", "users", type_="foreignkey")
    op.drop_index("ix_users_approved_by_id", table_name="users")
    op.drop_index("ix_users_status", table_name="users")
    op.drop_column("users", "must_change_password")
    op.drop_column("users", "approved_by_id")
    op.drop_column("users", "approved_at")
    op.drop_column("users", "status")
