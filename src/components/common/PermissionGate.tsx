// ============================================================
// SmartSite AI – PermissionGate
// Component-level access control. Hides the action, does not merely
// disable it: the backend remains the real authorization boundary.
// ============================================================
import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import type { Permission } from '@/types';
import { useAnyPermission, usePermission } from '@/hooks/usePermission';

interface CanProps {
  permission: Permission | Permission[];
  mode?: 'all' | 'any';
  children: ReactNode;
  /** Rendered when access is denied. Defaults to nothing. */
  fallback?: ReactNode;
  /** Show a disabled, non-clickable placeholder instead of removing the control. */
  disabledHint?: string;
}

export function Can({ permission, mode = 'all', children, fallback = null, disabledHint }: CanProps) {
  const list = Array.isArray(permission) ? permission : [permission];
  const all = usePermission(list);
  const any = useAnyPermission(list);
  const allowed = mode === 'any' ? any : all;

  if (allowed) return <>{children}</>;
  if (disabledHint) {
    return (
      <span
        title={disabledHint}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border text-xs text-muted-foreground/60 cursor-not-allowed select-none"
      >
        <Lock className="w-3.5 h-3.5" />
        {disabledHint}
      </span>
    );
  }
  return <>{fallback}</>;
}

/** Compact variant for single buttons: returns nothing when denied. */
export function IfPermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const allowed = usePermission(permission);
  if (!allowed) return null;
  return <>{children}</>;
}
