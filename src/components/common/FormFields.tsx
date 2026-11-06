// ============================================================
// SmartSite AI – Shared form fields
// One visual language for every create/edit screen, with inline
// zod error messages and mobile-friendly spacing.
// ============================================================
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const inputBase = 'w-full h-9 px-3 rounded-xl bg-muted/40 border text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/40 transition-colors';

export function Field({ label, error, hint, required, children, className }: {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      {label && (
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {label}
          {required && <span className="text-primary ml-1">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-[11px] text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground/70">{hint}</p>
      ) : null}
    </div>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

export function TextInput({ className, invalid, ...props }: InputProps) {
  return (
    <input
      {...props}
      className={cn(inputBase, invalid ? 'border-destructive/60' : 'border-border', className)}
    />
  );
}

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  invalid?: boolean;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
};

export function SelectInput({ className, invalid, options, placeholder, value, ...props }: SelectProps) {
  return (
    <select
      {...props}
      value={value}
      className={cn(inputBase, 'appearance-none pr-8', invalid ? 'border-destructive/60' : 'border-border', className)}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

type TextAreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean };

export function TextArea({ className, invalid, rows = 3, ...props }: TextAreaProps) {
  return (
    <textarea
      {...props}
      rows={rows}
      className={cn(
        'w-full px-3 py-2 rounded-xl bg-muted/40 border text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/40 transition-colors resize-none',
        invalid ? 'border-destructive/60' : 'border-border',
        className,
      )}
    />
  );
}

/** Two-column grid that collapses on mobile. */
export function FieldGrid({ cols = 2, children }: { cols?: 2 | 3; children: ReactNode }) {
  return (
    <div className={cn('grid gap-3', cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
      {children}
    </div>
  );
}

export function FormActions({ onCancel, submitting, submitLabel, extra }: {
  onCancel: () => void;
  submitting?: boolean;
  submitLabel?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap gap-2 pt-2">
      <button
        type="button"
        onClick={onCancel}
        className="flex-1 min-w-[120px] h-9 rounded-xl border border-border text-sm hover:bg-muted/50"
      >
        Annuler
      </button>
      {extra}
      <button
        type="submit"
        disabled={submitting}
        className="flex-1 min-w-[140px] h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
      >
        {submitting ? 'Enregistrement…' : (submitLabel ?? 'Enregistrer')}
      </button>
    </div>
  );
}
