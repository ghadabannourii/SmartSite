"""Garde anti-dérive : le catalogue FastAPI doit rester identique à NestJS."""
from __future__ import annotations

import re
from pathlib import Path

from app.permissions import PERMISSIONS, ROLES, permissions_for

_NEST_PERMISSIONS_TS = (
    Path(__file__).resolve().parents[2]
    / "backend"
    / "src"
    / "common"
    / "constants"
    / "permissions.ts"
)


def _nest_catalog() -> tuple[set[str], dict[str, set[str]]]:
    text = _NEST_PERMISSIONS_TS.read_text(encoding="utf-8")

    perms = re.search(r"export const PERMISSIONS = \[(.*?)\] as const;", text, re.S)
    assert perms, "PERMISSIONS introuvable dans permissions.ts"
    nest_permissions = set(re.findall(r"'([^']+)'", perms.group(1)))

    roles = re.search(r"export const ROLE_PERMISSIONS[^=]*=\s*\{(.*)\n\};", text, re.S)
    assert roles, "ROLE_PERMISSIONS introuvable dans permissions.ts"
    role_permissions: dict[str, set[str]] = {}
    for match in re.finditer(
        r"^  ([A-Z_]+):\s*\[(.*?)\],?$", roles.group(1), re.M | re.S
    ):
        role, body = match.group(1), match.group(2)
        role_permissions[role] = (
            set(nest_permissions)
            if "...PERMISSIONS" in body
            else set(re.findall(r"'([^']+)'", body))
        )
    return nest_permissions, role_permissions


def test_seven_roles_and_fifty_four_permissions_are_preserved() -> None:
    assert len(ROLES) == 7
    assert len(PERMISSIONS) == 54


def test_fastapi_catalog_matches_nestjs_exactly() -> None:
    nest_permissions, nest_roles = _nest_catalog()

    assert nest_permissions == set(PERMISSIONS)
    assert set(nest_roles) == set(ROLES)
    for role in ROLES:
        assert permissions_for(role) == nest_roles[role], role
