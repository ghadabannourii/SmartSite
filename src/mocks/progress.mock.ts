import type { ProgressUpdate } from '@/types';

export const MOCK_PROGRESS_UPDATES: ProgressUpdate[] = [
  { id: 'pr1', projectId: 'p1', taskId: 'tk6', reportedById: 'u4', progressPercent: 60, description: 'Structure niveaux 6 à 9 : dalle niveau 8 coulée, poteaux niveau 9 en cours de ferraillage.', photos: ['chantier_n8_dalle.jpg', 'ferraillage_n9.jpg'], reportDate: '2026-10-01', validated: true, validatedById: 'u3', createdAt: '2026-10-01T16:00:00Z' },
  { id: 'pr2', projectId: 'p1', taskId: 'tk6', reportedById: 'u4', progressPercent: 72, description: 'Niveau 9 coffrage terminé, bétonnage planifié semaine 44.', photos: ['coffrage_n9.jpg'], reportDate: '2026-10-15', validated: true, validatedById: 'u3', createdAt: '2026-10-15T15:30:00Z' },
  { id: 'pr3', projectId: 'p1', reportedById: 'u4', progressPercent: 62, description: 'Avancement global structure conforme au planning contractuel.', photos: [], reportDate: '2026-11-01', validated: false, createdAt: '2026-11-01T10:30:00Z' },
  { id: 'pr4', projectId: 'p2', taskId: 'tk12', reportedById: 'u9', progressPercent: 68, description: 'Structure R+1 achevée, démarrage R+2 Medina Mall.', photos: ['medina_r2.jpg'], reportDate: '2026-10-05', validated: true, validatedById: 'u2', createdAt: '2026-10-05T14:00:00Z' },
  { id: 'pr5', projectId: 'p2', reportedById: 'u9', progressPercent: 55, description: 'Retard constaté sur la structure, ressource complémentaire demandée.', photos: [], reportDate: '2026-11-02', validated: false, createdAt: '2026-11-02T09:00:00Z' },
  { id: 'pr6', projectId: 'p3', taskId: 'tk17', reportedById: 'u8', progressPercent: 40, description: 'Gros œuvre hôtel Rivage Bleu dans les délais.', photos: ['rivage_grosoeuvre.jpg'], reportDate: '2026-11-03', validated: true, validatedById: 'u2', createdAt: '2026-11-03T11:00:00Z' },
];
