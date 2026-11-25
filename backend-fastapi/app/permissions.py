"""Catalogue serveur des permissions — miroir de `permissions.ts` (NestJS).

Le JWT signé par NestJS contient `role` mais jamais `permissions` : accepter un
tableau venu du client serait une élévation de privilèges. Cette table est donc
la seule autorité côté service IA. `tests/test_permissions_parity.py` vérifie
qu'elle reste identique au catalogue NestJS.
"""
from __future__ import annotations

ROLES = frozenset(
    {
        "SUPER_ADMIN",
        "DIRECTOR",
        "PROJECT_MANAGER",
        "SITE_MANAGER",
        "PROCUREMENT_MANAGER",
        "QHSE_MANAGER",
        "CLIENT",
    }
)

PERMISSIONS = frozenset(
    {
        "users.read", "users.create", "users.update", "users.delete",
        "permissions.read", "permissions.update",
        "projects.read", "projects.create", "projects.update", "projects.delete",
        "employees.read", "employees.create", "employees.update", "employees.delete",
        "clients.read", "clients.create", "clients.update", "clients.delete",
        "suppliers.read", "suppliers.create", "suppliers.update", "suppliers.delete",
        "materials.read", "materials.create", "materials.update", "materials.delete",
        "materials.approve", "materials.receive", "materials.transfer",
        "inventory.read", "inventory.adjust",
        "orders.read", "orders.create", "orders.approve", "orders.cancel",
        "deliveries.read", "deliveries.receive",
        "tasks.read", "tasks.create", "tasks.update", "tasks.delete",
        "incidents.read", "incidents.create", "incidents.update", "incidents.delete",
        "reports.read", "reports.export", "audit.read",
        "settings.read", "settings.update",
        "ai.read", "ai.use",
        "notifications.read", "notifications.manage",
    }
)

_ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "SUPER_ADMIN": PERMISSIONS,
    "DIRECTOR": frozenset(
        {
            "users.read", "permissions.read", "projects.read", "projects.update",
            "employees.read", "clients.read", "clients.create", "clients.update",
            "suppliers.read", "materials.read", "inventory.read", "orders.read",
            "orders.approve", "deliveries.read", "tasks.read", "tasks.update",
            "incidents.read", "reports.read", "reports.export", "audit.read",
            "settings.read", "ai.read", "ai.use", "notifications.read",
        }
    ),
    "PROJECT_MANAGER": frozenset(
        {
            "projects.read", "projects.create", "projects.update", "employees.read",
            "clients.read", "suppliers.read", "materials.read", "materials.create",
            "materials.approve", "inventory.read", "orders.read", "orders.create",
            "deliveries.read", "tasks.read", "tasks.create", "tasks.update",
            "tasks.delete", "incidents.read", "reports.read", "reports.export",
            "settings.read", "ai.read", "ai.use", "notifications.read",
        }
    ),
    "SITE_MANAGER": frozenset(
        {
            "projects.read", "employees.read", "materials.read", "materials.create",
            "materials.receive", "materials.transfer", "inventory.read",
            "inventory.adjust", "orders.read", "deliveries.read",
            "deliveries.receive", "tasks.read", "tasks.create", "tasks.update",
            "incidents.read", "incidents.create", "incidents.update", "reports.read",
            "settings.read", "notifications.read",
        }
    ),
    "PROCUREMENT_MANAGER": frozenset(
        {
            "projects.read", "suppliers.read", "suppliers.create",
            "suppliers.update", "materials.read", "materials.create",
            "materials.update", "inventory.read", "inventory.adjust",
            "orders.read", "orders.create", "orders.approve", "orders.cancel",
            "deliveries.read", "deliveries.receive", "reports.read",
            "reports.export", "settings.read", "notifications.read",
        }
    ),
    "QHSE_MANAGER": frozenset(
        {
            "projects.read", "employees.read", "incidents.read", "incidents.create",
            "incidents.update", "incidents.delete", "reports.read", "reports.export",
            "settings.read", "ai.read", "notifications.read",
        }
    ),
    "CLIENT": frozenset({"projects.read", "reports.read", "notifications.read"}),
}


def permissions_for(role: object) -> frozenset[str]:
    """Unknown, missing or hostile roles receive no permission at all."""
    if not isinstance(role, str):
        return frozenset()
    return _ROLE_PERMISSIONS.get(role, frozenset())


def has_permission(role: object, code: str) -> bool:
    return code in permissions_for(role)
