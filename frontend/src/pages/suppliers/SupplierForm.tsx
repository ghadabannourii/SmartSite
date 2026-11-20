// ============================================================
// SmartSite AI – Supplier form (dialog, no dedicated route)
// Create / edit a supplier, wired to suppliersMockService.
// ============================================================
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { suppliersMockService } from '@/services/mock/suppliers.mock-service';
import type { Supplier, SupplierCategory } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export const CATEGORY_OPTIONS: Array<{ value: SupplierCategory; label: string }> = [
  { value: 'concrete', label: 'Béton' },
  { value: 'steel', label: 'Acier' },
  { value: 'electrical', label: 'Électricité' },
  { value: 'plumbing', label: 'Plomberie' },
  { value: 'equipment', label: 'Équipement' },
  { value: 'finishing', label: 'Finitions' },
  { value: 'chemicals', label: 'Chimie' },
  { value: 'general', label: 'Général' },
];

/** Suspended/blacklisted statuses are only reachable through the explicit status actions. */
const STATUS_OPTIONS = [
  { value: 'active', label: 'Actif' },
  { value: 'inactive', label: 'Inactif' },
];

const PAYMENT_OPTIONS = ['Comptant', '30 jours', '30 jours fin de mois', '45 jours', '60 jours'].map(v => ({ value: v, label: v }));

const TUNISIAN_PHONE = /^(\+216[\s.-]?)?([2-57-9]\d[\s.-]?){3}\d$/;

const schema = z.object({
  name: z.string().min(2, 'Nom requis'),
  contactPerson: z.string().min(2, 'Interlocuteur requis'),
  email: z.string().min(1, 'Email requis').email('Email invalide'),
  phone: z.string().min(1, 'Téléphone requis').regex(TUNISIAN_PHONE, 'Numéro tunisien invalide (ex. +216 71 700 001)'),
  address: z.string().min(3, 'Adresse requise'),
  city: z.string().min(2, 'Ville requise'),
  country: z.string().min(2, 'Pays requis'),
  taxId: z.string().min(3, 'ICE / matricule requis'),
  category: z.enum(['concrete', 'steel', 'electrical', 'plumbing', 'equipment', 'finishing', 'chemicals', 'general']),
  rating: z.coerce.number().min(0, 'Note min 0').max(5, 'Note max 5'),
  reliabilityScore: z.coerce.number().min(0, '0 minimum').max(100, '100 maximum'),
  qualityScore: z.coerce.number().min(0, '0 minimum').max(100, '100 maximum'),
  deliveryTime: z.coerce.number().min(0, 'Délai invalide').max(120, 'Délai max 120 j'),
  paymentTerms: z.string().min(1, 'Conditions de paiement requises'),
  status: z.enum(['active', 'inactive']),
  notes: z.string().optional(),
});

type FormValues = {
  name: string; contactPerson: string; email: string; phone: string; address: string; city: string;
  country: string; taxId: string; category: SupplierCategory; rating: number; reliabilityScore: number;
  qualityScore: number; deliveryTime: number; paymentTerms: string; status: 'active' | 'inactive'; notes: string;
};
type FieldErrors = Partial<Record<keyof FormValues, string>>;

const EMPTY: FormValues = {
  name: '', contactPerson: '', email: '', phone: '', address: '', city: '', country: 'Tunisie',
  taxId: '', category: 'general', rating: 3.5, reliabilityScore: 70, qualityScore: 75, deliveryTime: 5,
  paymentTerms: '30 jours', status: 'active', notes: '',
};

function toList(v: string): string[] { return v.split(',').map(s => s.trim()).filter(Boolean); }

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier?: Supplier | null;
  onSaved?: (supplier: Supplier) => void;
}

export default function SupplierForm({ open, onOpenChange, supplier, onSaved }: Props) {
  const isEdit = Boolean(supplier);
  const isBlocked = Boolean(supplier && supplier.status !== 'active' && supplier.status !== 'inactive');
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [categories, setCategories] = useState<SupplierCategory[]>(['general']);
  const [certsRaw, setCertsRaw] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (supplier) {
      setForm({
        name: supplier.name, contactPerson: supplier.contactPerson, email: supplier.email, phone: supplier.phone,
        address: supplier.address, city: supplier.city, country: supplier.country, taxId: supplier.taxId,
        category: supplier.category, rating: supplier.rating, reliabilityScore: supplier.reliabilityScore,
        qualityScore: supplier.qualityScore, deliveryTime: supplier.deliveryTime, paymentTerms: supplier.paymentTerms,
        status: supplier.status === 'inactive' ? 'inactive' : 'active', notes: supplier.notes ?? '',
      });
      setCategories(supplier.categories);
      setCertsRaw(supplier.certifications.join(', '));
    } else {
      setForm(EMPTY);
      setCategories(['general']);
      setCertsRaw('');
    }
  }, [open, supplier]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const toggleCategory = (cat: SupplierCategory) => {
    setCategories(prev => prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const mapped: FieldErrors = {};
      parsed.error.issues.forEach(issue => { mapped[issue.path[0] as keyof FormValues] = issue.message; });
      setErrors(mapped);
      toast.error('Corrigez les champs signalés');
      return;
    }
    if (categories.length === 0) {
      toast.error('Sélectionnez au moins une catégorie');
      return;
    }
    setSaving(true);
    try {
      const payload: Omit<Supplier, 'id' | 'createdAt'> = {
        ...form,
        // Keep a blocked status untouched here; only the explicit status actions can change it.
        status: (isBlocked && supplier ? supplier.status : form.status) as Supplier['status'],
        categories,
        certifications: toList(certsRaw),
      };
      if (isEdit && supplier) {
        const updated = await suppliersMockService.update(supplier.id, payload);
        toast.success('Fournisseur mis à jour');
        onSaved?.(updated);
      } else {
        // New suppliers always start active/inactive; blocked states require a dedicated action.
        const created = await suppliersMockService.create({ ...payload, status: form.status });
        toast.success('Fournisseur créé');
        onSaved?.(created);
      }
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Modifier ${supplier?.name}` : 'Nouveau fournisseur'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Raison sociale" required error={errors.name}>
            <TextInput value={form.name} onChange={e => set('name', e.target.value)} placeholder="SOTUBEMA – Société Tunisienne du Béton" invalid={!!errors.name} />
          </Field>
          <FieldGrid>
            <Field label="Interlocuteur" required error={errors.contactPerson}>
              <TextInput value={form.contactPerson} onChange={e => set('contactPerson', e.target.value)} placeholder="Hichem Dridi" invalid={!!errors.contactPerson} />
            </Field>
            <Field label="Statut" required hint={isBlocked ? 'Statut bloqué : utilisez les actions dédiées depuis la liste.' : undefined}>
              {isBlocked ? (
                <div className="h-9 flex items-center rounded-xl border border-border px-3 text-sm text-muted-foreground">
                  {supplier?.status === 'suspended' ? 'Suspendu' : 'Blacklisté'}
                </div>
              ) : (
                <SelectInput value={form.status} onChange={e => set('status', e.target.value as FormValues['status'])} options={STATUS_OPTIONS} />
              )}
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Email" required error={errors.email}>
              <TextInput type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="contact@fournisseur.tn" invalid={!!errors.email} />
            </Field>
            <Field label="Téléphone" required error={errors.phone}>
              <TextInput value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+216 71 700 001" invalid={!!errors.phone} />
            </Field>
          </FieldGrid>
          <Field label="Adresse" required error={errors.address}>
            <TextInput value={form.address} onChange={e => set('address', e.target.value)} placeholder="Zone Industrielle Charguia" invalid={!!errors.address} />
          </Field>
          <FieldGrid>
            <Field label="Ville" required error={errors.city}>
              <TextInput value={form.city} onChange={e => set('city', e.target.value)} placeholder="Tunis" invalid={!!errors.city} />
            </Field>
            <Field label="Pays" required error={errors.country}>
              <TextInput value={form.country} onChange={e => set('country', e.target.value)} placeholder="Tunisie" invalid={!!errors.country} />
            </Field>
          </FieldGrid>
          <Field label="ICE / Matricule fiscal" required error={errors.taxId}>
            <TextInput value={form.taxId} onChange={e => set('taxId', e.target.value)} placeholder="TN-SUP-001" invalid={!!errors.taxId} />
          </Field>
          <Field label="Catégorie principale" required>
            <SelectInput value={form.category} onChange={e => set('category', e.target.value as SupplierCategory)} options={CATEGORY_OPTIONS} />
          </Field>
          <Field label="Catégories livrées" hint="Cliquer pour cumuler plusieurs familles de matériaux">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map(opt => {
                const on = categories.includes(opt.value);
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => toggleCategory(opt.value)}
                    className={cn(
                      'text-xs px-2.5 py-1 rounded-full border transition-colors',
                      on ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted/40',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </Field>
          <FieldGrid cols={3}>
            <Field label="Délai livraison (j)" error={errors.deliveryTime}>
              <TextInput type="number" min={0} max={120} value={form.deliveryTime} onChange={e => set('deliveryTime', Number(e.target.value))} invalid={!!errors.deliveryTime} />
            </Field>
            <Field label="Conditions paiement" required error={errors.paymentTerms}>
              <SelectInput value={form.paymentTerms} onChange={e => set('paymentTerms', e.target.value)} options={PAYMENT_OPTIONS} invalid={!!errors.paymentTerms} />
            </Field>
            <Field label="Note (0-5)" error={errors.rating}>
              <TextInput type="number" min={0} max={5} step="0.1" value={form.rating} onChange={e => set('rating', Number(e.target.value))} invalid={!!errors.rating} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Fiabilité (%)" error={errors.reliabilityScore}>
              <TextInput type="number" min={0} max={100} value={form.reliabilityScore} onChange={e => set('reliabilityScore', Number(e.target.value))} invalid={!!errors.reliabilityScore} />
            </Field>
            <Field label="Qualité (%)" error={errors.qualityScore}>
              <TextInput type="number" min={0} max={100} value={form.qualityScore} onChange={e => set('qualityScore', Number(e.target.value))} invalid={!!errors.qualityScore} />
            </Field>
          </FieldGrid>
          <Field label="Certifications" hint="Séparées par des virgules">
            <TextArea value={certsRaw} onChange={e => setCertsRaw(e.target.value)} placeholder="ISO 9001, NF EN 206, CE" />
          </Field>
          <Field label="Notes">
            <TextArea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Zones livrées, remarques qualité…" />
          </Field>
          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer le fournisseur'} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
