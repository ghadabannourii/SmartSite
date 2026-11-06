// ============================================================
// SmartSite AI – Client form (dialog, no dedicated route)
// Create / edit a client, wired to clientsMockService.
// ============================================================
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { clientsMockService } from '@/services/mock/clients.mock-service';
import { auditMockService } from '@/services/mock/audit.mock-service';
import type { Client } from '@/types';
import { toast } from 'sonner';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Actif' },
  { value: 'inactive', label: 'Inactif' },
];

const TUNISIAN_PHONE = /^(\+216[\s.-]?)?([2-57-9]\d[\s.-]?){3}\d$/;

const schema = z.object({
  companyName: z.string().min(2, 'Raison sociale requise'),
  contactPerson: z.string().min(2, 'Interlocuteur requis'),
  email: z.string().min(1, 'Email requis').email('Email invalide'),
  phone: z.string().min(1, 'Téléphone requis').regex(TUNISIAN_PHONE, 'Numéro tunisien invalide (ex. +216 71 123 456)'),
  address: z.string().min(3, 'Adresse requise'),
  city: z.string().min(2, 'Ville requise'),
  country: z.string().min(2, 'Pays requis'),
  taxId: z.string().min(3, 'Identifiant fiscal requis'),
  status: z.enum(['active', 'inactive']),
  notes: z.string().optional(),
});

type FormValues = Omit<Client, 'id' | 'createdAt' | 'projectIds'>;
type FieldErrors = Partial<Record<keyof FormValues, string>>;

const EMPTY: FormValues = {
  companyName: '', contactPerson: '', email: '', phone: '', address: '', city: '', country: 'Tunisie', taxId: '', status: 'active', notes: '',
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | null;
  onSaved?: (client: Client) => void;
}

export default function ClientForm({ open, onOpenChange, client, onSaved }: Props) {
  const isEdit = Boolean(client);
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (client) {
      setForm({
        companyName: client.companyName, contactPerson: client.contactPerson, email: client.email,
        phone: client.phone, address: client.address, city: client.city, country: client.country,
        taxId: client.taxId, status: client.status, notes: client.notes ?? '',
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, client]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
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
    setSaving(true);
    try {
      const payload: Omit<Client, 'id' | 'createdAt'> = { ...form, projectIds: client?.projectIds ?? [] };
      if (isEdit && client) {
        const updated = await clientsMockService.update(client.id, payload);
        await auditMockService.log({
          userId: 'u1', action: 'UPDATE', module: 'Clients', resourceId: updated.id, resourceType: 'Client',
          description: `Modification client ${updated.companyName}`, ipAddress: '192.168.1.10', severity: 'info',
        });
        toast.success('Client mis à jour');
        onSaved?.(updated);
      } else {
        const created = await clientsMockService.create(payload);
        await auditMockService.log({
          userId: 'u1', action: 'CREATE', module: 'Clients', resourceId: created.id, resourceType: 'Client',
          description: `Création client ${created.companyName}`, ipAddress: '192.168.1.10', severity: 'info',
        });
        toast.success('Client créé');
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
          <DialogTitle>{isEdit ? `Modifier ${client?.companyName}` : 'Nouveau client'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Raison sociale" required error={errors.companyName}>
            <TextInput value={form.companyName} onChange={e => set('companyName', e.target.value)} placeholder="Groupe Immobilier Carthage" invalid={!!errors.companyName} />
          </Field>
          <FieldGrid>
            <Field label="Interlocuteur" required error={errors.contactPerson}>
              <TextInput value={form.contactPerson} onChange={e => set('contactPerson', e.target.value)} placeholder="Tarek Chaabane" invalid={!!errors.contactPerson} />
            </Field>
            <Field label="Statut" required>
              <SelectInput value={form.status} onChange={e => set('status', e.target.value as Client['status'])} options={STATUS_OPTIONS} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Email" required error={errors.email}>
              <TextInput type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="contact@societe.tn" invalid={!!errors.email} />
            </Field>
            <Field label="Téléphone" required error={errors.phone}>
              <TextInput value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+216 71 123 456" invalid={!!errors.phone} />
            </Field>
          </FieldGrid>
          <Field label="Adresse" required error={errors.address}>
            <TextInput value={form.address} onChange={e => set('address', e.target.value)} placeholder="5 Rue du Lac" invalid={!!errors.address} />
          </Field>
          <FieldGrid cols={3}>
            <Field label="Ville" required error={errors.city}>
              <TextInput value={form.city} onChange={e => set('city', e.target.value)} placeholder="Tunis" invalid={!!errors.city} />
            </Field>
            <Field label="Pays" required error={errors.country}>
              <TextInput value={form.country} onChange={e => set('country', e.target.value)} placeholder="Tunisie" invalid={!!errors.country} />
            </Field>
            <Field label="ID fiscal" required error={errors.taxId}>
              <TextInput value={form.taxId} onChange={e => set('taxId', e.target.value)} placeholder="TN-100-2456-A" invalid={!!errors.taxId} />
            </Field>
          </FieldGrid>
          <Field label="Notes" hint="Contexte commercial, conditions de paiement…">
            <TextArea value={form.notes ?? ''} onChange={e => set('notes', e.target.value)} placeholder="Client prioritaire, partenariat depuis 2021…" />
          </Field>
          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer le client'} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
