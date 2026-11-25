import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, Ban, Camera, CheckCircle2, Download, Eye, FileJson, Flag, Layers, Loader2,
  MapPin, RefreshCw, Shield, ShieldAlert, Trash2, Upload, XCircle,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Can } from '@/components/common/PermissionGate';
import { usePermission } from '@/hooks/usePermission';
import { Field, FieldGrid, SelectInput, TextInput } from '@/components/common/FormFields';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { aiMockService, type DetectionReview } from '@/services/mock/ai.mock-service';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import {
  aiApiService, aiErrorMessage, toVisionApiType, toVisionAnalysis,
  type AiVisionAnalysisType, type VisionAnalysisLike, type VisionDisplayType,
} from '@/services/api/ai.api-service';
import { isApiMode } from '@/lib/auth-config';
import { projectsService } from '@/services/projects.service';
import { useAuthStore } from '@/stores/auth-store';
import type { CVAnalysis, CVDetection, IncidentSeverity, Project } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const ANALYSIS_TYPE_LABELS: Record<CVAnalysis['analysisType'], string> = {
  ppe: 'Détection EPI', site_safety: 'Sécurité chantier', progress: 'Avancement', defect: 'Détection défauts',
};

const ANALYSIS_TYPE_COLORS: Record<CVAnalysis['analysisType'], string> = {
  ppe: 'bg-red-500/10 text-red-400 border-red-500/20',
  site_safety: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  progress: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  defect: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
};

const API_MODE = isApiMode();

/** Libellés FastAPI conservés tels quels en mode API ; la démo garde ses quatre entrées. */
const API_ANALYSIS_TYPE_LABELS: Partial<Record<AiVisionAnalysisType, string>> = {
  helmet: 'Casque (API)', safety_vest: 'Gilet (API)', ppe_check: 'Contrôle EPI (API)',
  hazard: 'Danger (API)', defect: 'Défaut (API)', progress_comparison: 'Avancement (API)',
};

const API_ANALYSIS_TYPE_COLORS: Partial<Record<AiVisionAnalysisType, string>> = {
  helmet: 'bg-red-500/10 text-red-400 border-red-500/20',
  safety_vest: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  ppe_check: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  hazard: 'bg-destructive/10 text-destructive border-destructive/20',
  defect: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  progress_comparison: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
};

// La démo conserve ses libellés, y compris pour « defect », partagé avec FastAPI.
const TYPE_LABELS = {
  ...API_ANALYSIS_TYPE_LABELS,
  ...ANALYSIS_TYPE_LABELS,
} as Record<VisionDisplayType, string>;

const TYPE_COLORS = {
  ...API_ANALYSIS_TYPE_COLORS,
  ...ANALYSIS_TYPE_COLORS,
} as Record<VisionDisplayType, string>;

const STATUS_META: Record<CVAnalysis['status'], { label: string; className: string }> = {
  pending: { label: 'En attente', className: 'bg-muted/50 text-muted-foreground border-border' },
  processing: { label: 'En cours', className: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  completed: { label: 'Terminée', className: 'bg-green-500/10 text-green-400 border-green-500/20' },
  failed: { label: 'Échouée', className: 'bg-destructive/10 text-destructive border-destructive/20' },
};

const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  low: 'Faible', medium: 'Moyenne', high: 'Élevée', critical: 'Critique',
};

const RISK_KEYWORDS = ['sans', 'absence', 'risque', 'non conforme', 'anomalie', 'fissure', 'délaminage', 'encombr', 'obstruct', 'défaut', 'danger', 'expos'];

const THUMB_MAX_EDGE = 480;
const THUMB_QUALITY = 0.65;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

interface PendingUpload {
  file: File;
  imageUrl: string;
}

/** Client-side guardrails before any simulated analysis. */
function validateImage(file: File): string | null {
  if (!ACCEPTED_MIME.includes(file.type)) return 'Format non accepté : utilisez une image JPEG, PNG ou WebP.';
  if (file.size === 0) return 'Le fichier est vide.';
  if (file.size > MAX_FILE_BYTES) return 'Image trop volumineuse : 5 Mo maximum (la miniature est ensuite réduite localement).';
  return null;
}

function downloadFile(content: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const isRisky = (label: string) => RISK_KEYWORDS.some(keyword => label.toLowerCase().includes(keyword));
const keyOf = (analysisId: string, index: number) => `${analysisId}#${index}`;

/** Réduit l'image côté navigateur : seule la miniature est persistée, elle survit au rechargement. */
async function downscaleToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Fichier image illisible.'));
      el.src = objectUrl;
    });
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    if (longest === 0) throw new Error('Fichier image vide.');
    const scale = Math.min(1, THUMB_MAX_EDGE / longest);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible dans ce navigateur.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', THUMB_QUALITY);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const SCENE_HUES: Record<string, number> = {
  'ppe-cran': 205, grue: 198, structure: 215, dalle: 222, maconnerie: 32, coffrage: 250,
};

/** Schéma de démonstration pour les analyses livrées sans fichier réel (`demo://…`). */
function sceneDataUrl(sceneId: string): string {
  const hue = SCENE_HUES[sceneId.replace('demo://scene/', '')] ?? 205;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320">
<rect width="480" height="320" fill="hsl(${hue},30%,14%)"/>
<rect y="250" width="480" height="70" fill="hsl(${hue},16%,20%)"/>
<rect x="34" y="118" width="150" height="132" fill="hsl(${hue},22%,28%)"/>
<rect x="52" y="94" width="114" height="24" fill="hsl(${hue},24%,34%)"/>
<rect x="208" y="152" width="122" height="98" fill="hsl(${hue},20%,25%)"/>
<rect x="300" y="56" width="12" height="194" fill="hsl(${hue},14%,38%)"/>
<rect x="250" y="56" width="128" height="10" fill="hsl(${hue},14%,38%)"/>
<g fill="hsl(${(hue + 24) % 360},55%,52%)" opacity="0.55">
<rect x="80" y="198" width="15" height="42"/><rect x="148" y="190" width="15" height="50"/><rect x="268" y="204" width="15" height="36"/>
</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const resolveImageSrc = (imageUrl: string) => (imageUrl.startsWith('demo://') ? sceneDataUrl(imageUrl) : imageUrl);

function SafetyScoreBadge({ score }: { score: number }) {
  const color = score >= 80 ? 'text-green-400 bg-green-500/10 border-green-500/20' : score >= 60 ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' : 'text-destructive bg-destructive/10 border-destructive/20';
  return (
    <div className={cn('flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-bold', color)}>
      <Shield className="w-3 h-3" />
      Score: {score}/100
    </div>
  );
}

function ReviewBadge({ status }: { status: DetectionReview['status'] }) {
  return (
    <span className={cn(
      'text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap',
      status === 'accepted' ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-muted/50 text-muted-foreground border-border',
    )}>
      {status === 'accepted' ? 'Acceptée' : 'Refusée'}
    </span>
  );
}

function BboxOverlay({ detections, reviewOf, activeIndex }: {
  detections: CVDetection[];
  reviewOf: (index: number) => DetectionReview | undefined;
  activeIndex: number | null;
}) {
  return (
    <>
      {detections.map((det, index) => {
        if (!det.bbox) return null;
        const review = reviewOf(index);
        const accepted = review?.status === 'accepted';
        const border = review?.status === 'rejected'
          ? 'border-muted-foreground/70'
          : accepted
            ? isRisky(det.label) ? 'border-red-400' : 'border-green-400'
            : 'border-yellow-400/90';
        const chip = review?.status === 'rejected'
          ? 'bg-muted-foreground text-background'
          : accepted
            ? isRisky(det.label) ? 'bg-red-400 text-background' : 'bg-green-400 text-background'
            : 'bg-yellow-400 text-background';
        return (
          <div
            key={index}
            className={cn('absolute border-2 rounded-sm transition-shadow', border, activeIndex === index && 'ring-2 ring-primary shadow-[0_0_18px_rgba(0,0,0,0.55)]')}
            style={{ left: `${det.bbox[0]}%`, top: `${det.bbox[1]}%`, width: `${det.bbox[2]}%`, height: `${det.bbox[3]}%` }}
          >
            <span className={cn('absolute -top-[15px] left-0 max-w-[180px] truncate rounded-sm px-1 text-[9px] font-semibold leading-[15px]', chip)}>
              {det.label}
            </span>
          </div>
        );
      })}
    </>
  );
}

interface AnalysisCardProps {
  analysis: VisionAnalysisLike;
  projectName: string;
  reviewedCount: number;
  incidentCount: number;
  reanalyzing: boolean;
  onOpen: () => void;
  onReanalyze: () => void;
  onDelete: () => void;
}

function AnalysisCard({ analysis, projectName, reviewedCount, incidentCount, reanalyzing, onOpen, onReanalyze, onDelete }: AnalysisCardProps) {
  const [imgError, setImgError] = useState(false);
  const src = useMemo(() => resolveImageSrc(analysis.imageUrl), [analysis.imageUrl]);
  const pending = analysis.detections.length - reviewedCount;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}
      className="glass-card overflow-hidden hover:shadow-lg transition-all cursor-pointer"
    >
      <div className="relative h-40 bg-muted/20 overflow-hidden">
        {!imgError ? (
          <img
            src={src}
            alt={analysis.imageName}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Camera className="w-10 h-10 text-muted-foreground/30" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute top-2 left-3">
          <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border', STATUS_META[analysis.status].className)}>
            {STATUS_META[analysis.status].label}
          </span>
        </div>
        <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
          <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border truncate max-w-[55%]', TYPE_COLORS[analysis.analysisType])}>
            {TYPE_LABELS[analysis.analysisType]}
          </span>
          {analysis.status === 'completed' && <SafetyScoreBadge score={analysis.safetyScore} />}
        </div>
      </div>

      <div className="p-4">
        <p className="text-xs font-medium truncate mb-1">{analysis.imageName}</p>
        <p className="text-[10px] text-muted-foreground truncate mb-2">{projectName}</p>

        {analysis.status === 'completed' ? (
          <>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-2">
              Détections ({analysis.detections.length})
            </p>
            <div className="space-y-1.5">
              {analysis.detections.slice(0, 4).map((det, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', det.confidence > 0.85 ? 'bg-green-400' : det.confidence > 0.70 ? 'bg-yellow-400' : 'bg-muted-foreground')} />
                  <span className="text-xs text-muted-foreground flex-1 truncate">{det.label}</span>
                  <span className="text-[10px] font-mono text-muted-foreground">{Math.round(det.confidence * 100)}%</span>
                </div>
              ))}
              {analysis.detections.length > 4 && (
                <p className="text-[10px] text-muted-foreground">+ {analysis.detections.length - 4} autre(s) détection(s)</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-3 border-t border-border pt-2">
              <span className={cn(
                'text-[10px] px-2 py-0.5 rounded-full border',
                API_MODE
                  ? 'bg-muted/50 text-muted-foreground border-border'
                  : pending === 0
                    ? 'bg-green-500/10 text-green-400 border-green-500/20'
                    : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
              )}>
                {API_MODE
                  ? `${analysis.detections.length} détection(s) FastAPI`
                  : pending === 0
                    ? `${reviewedCount}/${analysis.detections.length} validée(s)`
                    : `${pending} à valider`}
              </span>
              {incidentCount > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full border bg-destructive/10 text-destructive border-destructive/20">
                  {incidentCount} incident(s)
                </span>
              )}
            </div>
            {analysis.notes && (
              <p className="text-[10px] text-muted-foreground mt-2 italic">{analysis.notes}</p>
            )}
          </>
        ) : analysis.status === 'processing' ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Analyse en cours...
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-destructive">
              <AlertTriangle className="w-3.5 h-3.5" /> Analyse échouée
            </div>
            {analysis.notes && <p className="text-[10px] text-muted-foreground italic">{analysis.notes}</p>}
            {!API_MODE && (
              <Can permission="ai.use" fallback={null}>
                <button
                  onClick={e => { e.stopPropagation(); onReanalyze(); }}
                  disabled={reanalyzing}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-[11px] hover:border-primary/40 hover:bg-primary/5 disabled:opacity-60 transition-colors"
                >
                  {reanalyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                  Relancer l'analyse
                </button>
              </Can>
            )}
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-muted-foreground">
            {new Date(analysis.uploadedAt).toLocaleDateString('fr-FR')}
            {analysis.analyzedAt && ` · Analysé en ${Math.round((new Date(analysis.analyzedAt).getTime() - new Date(analysis.uploadedAt).getTime()) / 1000)}s`}
          </span>
          <Can permission="ai.use" fallback={null}>
            <button
              onClick={e => { e.stopPropagation(); onDelete(); }}
              title={API_MODE
                ? "Retirer l'aperçu local (FastAPI n'expose pas de suppression)"
                : "Supprimer l'analyse et libérer une place dans le quota"}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-border text-[10px] text-muted-foreground hover:text-destructive hover:border-destructive/40 hover:bg-destructive/5 transition-colors"
            >
              <Trash2 className="w-3 h-3" /> Supprimer
            </button>
          </Can>
        </div>
      </div>
    </div>
  );
}

export default function ComputerVision() {
  const { user } = useAuthStore();
  const canUse = usePermission('ai.use');
  const canCreateIncident = usePermission('incidents.create');
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [analyses, setAnalyses] = useState<VisionAnalysisLike[]>([]);
  const [reviews, setReviews] = useState<DetectionReview[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reanalyzingId, setReanalyzingId] = useState<string | null>(null);
  const [apiVisionTypes, setApiVisionTypes] = useState<AiVisionAnalysisType[]>([]);
  const [apiDisclaimer, setApiDisclaimer] = useState<string | null>(null);

  const [analysisType, setAnalysisType] = useState<VisionDisplayType>('ppe');
  const [uploadProjectId, setUploadProjectId] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | VisionDisplayType>('all');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [openId, setOpenId] = useState<string | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [incidentIndex, setIncidentIndex] = useState<number | null>(null);
  const [incidentForm, setIncidentForm] = useState<{ severity: IncidentSeverity; location: string; projectId: string }>({ severity: 'high', location: '', projectId: '' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      if (API_MODE) {
        // FastAPI n'a pas d'endpoint de liste : aucune analyse n'est restaurée.
        const [types, projectsData] = await Promise.all([
          aiApiService.listVisionAnalysisTypes(),
          projectsService.getAll(),
        ]);
        setApiVisionTypes(types);
        // Le type par défaut de la démo (« ppe ») n'existe pas côté FastAPI.
        setAnalysisType(prev => types.includes(prev as AiVisionAnalysisType) ? prev : types[0] ?? prev);
        setProjects(projectsData);
        setAnalyses([]);
        setReviews([]);
        setQuotaError(null);
        return;
      }
      const [analysesData, reviewsData, projectsData] = await Promise.all([
        aiMockService.listAnalyses(),
        aiMockService.listDetectionReviews(),
        projectsMockService.getAll(),
      ]);
      setAnalyses(analysesData);
      setReviews(reviewsData);
      setProjects(projectsData);
      setQuotaError(aiMockService.quotaReached()
        ? `Quota de démonstration atteint (${aiMockService.analysisQuota()} analyses). Supprimez une analyse pour en lancer une nouvelle.`
        : null);
    } catch (error) {
      if (!API_MODE) throw error;
      toast.error(aiErrorMessage(error, 'Chargement du module vision impossible.'));
      setApiVisionTypes([]);
      setProjects([]);
      setAnalyses([]);
      setReviews([]);
    }
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      setLoading(true);
      await load();
      setLoading(false);
    };
    bootstrap();
  }, [load]);

  useEffect(() => {
    if (!uploadProjectId && projects.length > 0) setUploadProjectId(projects[0].id);
  }, [projects, uploadProjectId]);

  const reviewIndex = useMemo(() => new Map(reviews.map(r => [keyOf(r.analysisId, r.detectionIndex), r])), [reviews]);
  const projectById = useMemo(() => new Map(projects.map(p => [p.id, p])), [projects]);
  const projectName = useCallback((id?: string) => (id ? projectById.get(id)?.name ?? 'Projet supprimé' : 'Sans projet'), [projectById]);

  const scopedAnalyses = useMemo(
    () => analyses.filter(a => (!projectFilter || a.projectId === projectFilter) && (!statusFilter || a.status === statusFilter)),
    [analyses, projectFilter, statusFilter],
  );

  const visibleAnalyses = useMemo(
    () => scopedAnalyses.filter(a => typeFilter === 'all' || a.analysisType === typeFilter),
    [scopedAnalyses, typeFilter],
  );

  const scopedReviews = useMemo(() => {
    const ids = new Set(visibleAnalyses.map(a => a.id));
    return reviews.filter(r => ids.has(r.analysisId));
  }, [reviews, visibleAnalyses]);

  const completedAnalyses = useMemo(() => visibleAnalyses.filter(a => a.status === 'completed'), [visibleAnalyses]);
  const avgScore = completedAnalyses.length
    ? Math.round(completedAnalyses.reduce((s, a) => s + a.safetyScore, 0) / completedAnalyses.length)
    : 0;
  const lowScoreCount = completedAnalyses.filter(a => a.safetyScore < 70).length;
  const totalDetections = completedAnalyses.reduce((s, a) => s + a.detections.length, 0);
  const acceptedCount = scopedReviews.filter(r => r.status === 'accepted').length;
  const rejectedCount = scopedReviews.filter(r => r.status === 'rejected').length;
  const pendingCount = Math.max(0, totalDetections - scopedReviews.length);
  const incidentCount = scopedReviews.filter(r => r.incidentReference).length;

  const openAnalysis = useMemo(() => analyses.find(a => a.id === openId) ?? null, [analyses, openId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !canUse) return;
    if (fileInputRef.current) fileInputRef.current.value = '';
    const invalid = validateImage(file);
    if (invalid) {
      toast.error(invalid);
      return;
    }
    if (!API_MODE && aiMockService.quotaReached()) {
      setQuotaError(`Quota de démonstration atteint (${aiMockService.analysisQuota()} analyses). Supprimez une analyse pour en lancer une nouvelle.`);
      return;
    }
    setUploading(true);
    try {
      const imageUrl = await downscaleToDataUrl(file);
      setPendingUpload({ file, imageUrl });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Image illisible');
    } finally {
      setUploading(false);
    }
  };

  const confirmUpload = async () => {
    if (!pendingUpload || !user || !canUse) return;
    setUploading(true);
    try {
      if (API_MODE) {
        const result = await aiApiService.analyzeImage({
          filename: pendingUpload.file.name,
          contentType: pendingUpload.file.type,
          sizeBytes: pendingUpload.file.size,
          analysisType: toVisionApiType(analysisType),
        });
        const analysis = toVisionAnalysis(result, {
          imageUrl: pendingUpload.imageUrl,
          projectId: uploadProjectId || undefined,
          uploadedById: user.id,
        });
        setAnalyses(prev => [analysis, ...prev]);
        setApiDisclaimer(result.disclaimer);
        toast.success(`Analyse FastAPI terminée · ${result.detections.length} détection(s)`);
        setPendingUpload(null);
        return;
      }
      const result = await aiMockService.analyzeImage({
        imageUrl: pendingUpload.imageUrl,
        imageName: pendingUpload.file.name,
        analysisType: analysisType as CVAnalysis['analysisType'],
        projectId: uploadProjectId || undefined,
        uploadedById: user.id,
      });
      toast.success(`Analyse simulée terminée · ${result.detections.length} détection(s) à valider`);
      setPendingUpload(null);
      await load();
    } catch (error) {
      const message = API_MODE
        ? aiErrorMessage(error, 'Erreur lors de l\'analyse')
        : error instanceof Error ? error.message : 'Erreur lors de l\'analyse';
      if (API_MODE) toast.error(message);
      else {
        setQuotaError(message);
        toast.error(message);
      }
      setPendingUpload(null);
    } finally {
      setUploading(false);
    }
  };

  const exportAnalyses = (format: 'json' | 'csv') => {
    const rows = analyses.map(a => ({
      id: a.id, image: a.imageName, projet: projectName(a.projectId),
      type: TYPE_LABELS[a.analysisType], statut: STATUS_META[a.status].label,
      score: a.safetyScore, detections: a.detections.length,
      validees: reviews.filter(r => r.analysisId === a.id && r.status === 'accepted').length,
      incidents: reviews.filter(r => r.analysisId === a.id && r.incidentReference).length,
      date: a.uploadedAt,
    }));
    if (format === 'json') {
      const payload = API_MODE
        ? { generatedAt: new Date().toISOString(), simulation: true, source: 'FastAPI', analyses: rows }
        : { generatedAt: new Date().toISOString(), simulation: true, analyses: rows };
      downloadFile(JSON.stringify(payload, null, 2),
        `vision-analyses-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    } else {
      const columns = ['id', 'image', 'projet', 'type', 'statut', 'score', 'detections', 'validees', 'incidents', 'date'] as const;
      const csv = [columns.join(';'), ...rows.map(r => columns.map(c => `"${String(r[c]).replace(/"/g, '""')}"`).join(';'))].join('\n');
      downloadFile(`\uFEFF${csv}`, `vision-analyses-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
    }
    toast.success(API_MODE
      ? `Export ${format.toUpperCase()} généré (données FastAPI)`
      : `Export ${format.toUpperCase()} généré (simulation)`);
  };

  const handleReanalyze = async (analysisId: string) => {
    if (!canUse) { toast.error('Relance non autorisée'); return; }
    if (API_MODE) { toast.info('Relance indisponible en mode API : FastAPI ne expose pas cet endpoint.'); return; }
    setReanalyzingId(analysisId);
    try {
      const updated = await aiMockService.reanalyze(analysisId);
      if (updated) toast.success('Analyse relancée · résultat simulé');
      else toast.error('Analyse introuvable');
      await load();
    } catch {
      toast.error('La relance a échoué');
    } finally {
      setReanalyzingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId || !canUse) { toast.error('Suppression non autorisée'); return; }
    setBusy(true);
    try {
      if (API_MODE) {
        // Aucun endpoint de suppression côté FastAPI : on retire seulement l'aperçu local.
        setAnalyses(prev => prev.filter(a => a.id !== deleteId));
        if (openId === deleteId) setOpenId(null);
        toast.success('Aperçu local supprimé (aucun endpoint FastAPI de suppression)');
        return;
      }
      await aiMockService.deleteAnalysis(deleteId);
      if (openId === deleteId) setOpenId(null);
      toast.success('Analyse supprimée · place libérée dans le quota');
      await load();
    } catch {
      toast.error('La suppression a échoué');
    } finally {
      setBusy(false);
      setDeleteId(null);
    }
  };

  const handleReview = async (analysis: VisionAnalysisLike, index: number, detection: CVDetection, status: DetectionReview['status']) => {
    if (!user || !canUse) { toast.error('Validation non autorisée'); return; }
    if (API_MODE) { toast.info('Validation humaine indisponible en mode API : aucun endpoint FastAPI dédié.'); return; }
    setBusy(true);
    try {
      await aiMockService.setDetectionReview({
        analysisId: analysis.id,
        detectionIndex: index,
        label: detection.label,
        status,
        reviewedById: user.id,
      });
      setReviews(await aiMockService.listDetectionReviews());
      toast.success(status === 'accepted' ? `« ${detection.label} » acceptée` : `« ${detection.label} » refusée`);
    } catch {
      toast.error('La revue n\'a pas pu être enregistrée');
    } finally {
      setBusy(false);
    }
  };

  const openIncidentForm = (index: number) => {
    if (!canCreateIncident) { toast.error('Déclaration d’incident non autorisée'); return; }
    if (API_MODE) { toast.info('Déclaration indisponible en mode API : aucun endpoint FastAPI dédié.'); return; }
    const projectId = openAnalysis?.projectId ?? uploadProjectId ?? projects[0]?.id ?? '';
    const project = projectById.get(projectId);
    setIncidentForm({ severity: 'high', location: project?.address || 'Zone du chantier', projectId });
    setIncidentIndex(index);
  };

  const changeIncidentProject = (projectId: string) => {
    const project = projectById.get(projectId);
    setIncidentForm(prev => ({ ...prev, projectId, location: project?.address ?? prev.location }));
  };

  const submitIncident = () => {
    if (!incidentForm.projectId) {
      toast.error('Sélectionnez un projet pour rattacher l\'incident.');
      return;
    }
    if (!incidentForm.location.trim()) {
      toast.error('Précisez la localisation sur le chantier.');
      return;
    }
    setConfirmOpen(true);
  };

  const createIncident = async () => {
    if (API_MODE) { toast.info('Déclaration indisponible en mode API.'); setConfirmOpen(false); return; }
    if (!openAnalysis || incidentIndex === null || !user || !canCreateIncident) {
      toast.error('Déclaration d’incident non autorisée');
      return;
    }
    const detection = openAnalysis.detections[incidentIndex];
    setBusy(true);
    try {
      const { reference } = await aiMockService.createIncidentFromDetection({
        analysisId: openAnalysis.id,
        detectionIndex: incidentIndex,
        label: detection.label,
        projectId: incidentForm.projectId,
        location: incidentForm.location.trim(),
        reportedById: user.id,
        severity: incidentForm.severity,
        confidence: detection.confidence,
      });
      setReviews(await aiMockService.listDetectionReviews());
      setIncidentIndex(null);
      toast.success(`Incident ${reference} déclaré`, {
        action: { label: 'Ouvrir les incidents', onClick: () => navigate('/incidents') },
      });
    } catch {
      toast.error('Création de l\'incident impossible');
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  };

  const resetFilters = () => {
    setTypeFilter('all');
    setProjectFilter('');
    setStatusFilter('');
  };

  const filtersActive = typeFilter !== 'all' || projectFilter !== '' || statusFilter !== '';
  const reviewerName = user ? `${user.firstName} ${user.lastName}` : 'Utilisateur';
  const typeFilterEntries: [VisionDisplayType, string][] = API_MODE
    ? apiVisionTypes.map(v => [v, TYPE_LABELS[v] ?? v])
    : (Object.entries(ANALYSIS_TYPE_LABELS) as [VisionDisplayType, string][]);

  return (
    <DashboardLayout>
      <PageHeader
        title="Vision par Ordinateur"
        subtitle={API_MODE
          ? 'Analyse FastAPI (simulée) d’images de chantier — la validation humaine reste locale'
          : 'Analyse simulée d\'images de chantier et validation humaine des détections'}
        icon={<Eye className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportAnalyses('csv')}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border text-xs hover:bg-muted/50"
              title="Exporter les analyses en CSV"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              onClick={() => exportAnalyses('json')}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border text-xs hover:bg-muted/50"
              title="Exporter les analyses en JSON"
            >
              <FileJson className="w-3.5 h-3.5" /> JSON
            </button>
            <select
              value={uploadProjectId}
              onChange={e => setUploadProjectId(e.target.value)}
              className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none"
            >
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select
              value={analysisType}
              onChange={e => setAnalysisType(e.target.value as VisionDisplayType)}
              className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none"
            >
              {(API_MODE
                ? apiVisionTypes.map(v => [v, TYPE_LABELS[v] ?? v] as [VisionDisplayType, string])
                : Object.entries(ANALYSIS_TYPE_LABELS) as [VisionDisplayType, string][]
              ).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUpload} className="hidden" />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!canUse || uploading || projects.length === 0 || (!API_MODE && aiMockService.quotaReached())}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
              title="JPEG, PNG ou WebP · 5 Mo maximum"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? 'Préparation...' : 'Analyser image'}
            </button>
          </div>
        }
      />

      <div className="flex items-center gap-3 p-3 mb-5 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
        <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />
        <p className="text-xs text-muted-foreground">
          {API_MODE ? (
            <>
              <strong className="text-yellow-400">Mode API</strong> — {apiDisclaimer ?? "Analyse FastAPI simulée : aucun modèle de vision n'est exécuté."}
              {' '}Seuls le nom, le type et la taille du fichier sont envoyés ; l'image n'est pas téléversée. Les résultats de cette session ne sont pas persistés.
            </>
          ) : (
            <>
              <strong className="text-yellow-400">Mode démonstration</strong> — Les détections sont simulées par le moteur de démonstration :
              elles ne sont pas déduites des pixels de votre image. L'image est réduite en miniature puis stockée en local, elle reste donc visible
              après rechargement. Chaque détection doit être acceptée ou refusée avant déclaration d'un incident.
            </>
          )}
        </p>
      </div>

      {!API_MODE && quotaError && (
        <div className="flex items-start gap-3 p-3 mb-5 rounded-xl bg-destructive/5 border border-destructive/20">
          <Ban className="w-4 h-4 text-destructive flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs text-destructive">{quotaError}</p>
            <p className="text-[10px] text-muted-foreground mt-1">
              Le quota est de {aiMockService.analysisQuota()} analyses dans cette démonstration. Supprimez une analyse existante pour en lancer une nouvelle.
            </p>
          </div>
          <button
            onClick={() => setQuotaError(null)}
            className="text-[10px] text-muted-foreground hover:text-foreground underline underline-offset-2"
          >
            Masquer
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <StatCard title="Images analysées" value={completedAnalyses.length} subtitle={`sur ${visibleAnalyses.length} analyse(s) filtrée(s)`} icon={<Camera className="w-5 h-5" />} color="primary" />
        <StatCard title="Score sécurité moyen" value={completedAnalyses.length ? `${avgScore}/100` : '—'} subtitle="sur la sélection filtrée" icon={<Shield className="w-5 h-5" />} color={avgScore >= 80 ? 'primary' : avgScore >= 60 ? 'orange' : 'red'} />
        <StatCard title="Alertes sécurité" value={lowScoreCount} subtitle="Score < 70" icon={<AlertTriangle className="w-5 h-5" />} color="red" />
        <StatCard title="Détections à valider" value={pendingCount} subtitle={`${totalDetections} détection(s) au total`} icon={<Layers className="w-5 h-5" />} color="purple" />
        <StatCard title="Avis humains" value={`${acceptedCount} / ${rejectedCount}`} subtitle="Acceptées / Refusées" icon={<CheckCircle2 className="w-5 h-5" />} color="cyan" />
        <StatCard title="Incidents déclarés" value={incidentCount} subtitle="Depuis les détections validées" icon={<ShieldAlert className="w-5 h-5" />} color="orange" />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <button
          onClick={() => setTypeFilter('all')}
          className={cn(
            'px-3 py-1.5 rounded-xl text-xs border transition-colors',
            typeFilter === 'all' ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted/40 text-muted-foreground border-border hover:text-foreground',
          )}
        >
          Toutes ({scopedAnalyses.length})
        </button>
        {typeFilterEntries.map(([value, label]) => {
          const count = scopedAnalyses.filter(a => a.analysisType === value).length;
          const selected = typeFilter === value;
          return (
            <button
              key={value}
              onClick={() => setTypeFilter(selected ? 'all' : value)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs border transition-colors',
                TYPE_COLORS[value],
                selected ? 'ring-1 ring-primary/50 font-semibold' : 'opacity-80 hover:opacity-100',
              )}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <select
          value={projectFilter}
          onChange={e => setProjectFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm text-muted-foreground focus:outline-none"
        >
          <option value="">Tous les projets</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm text-muted-foreground focus:outline-none"
        >
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">{visibleAnalyses.length} analyse(s) affichée(s)</span>
        {filtersActive && (
          <button onClick={resetFilters} className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
            Réinitialiser
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="glass-card h-72 animate-pulse" />)}
        </div>
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={<Camera className="w-8 h-8" />}
          title="Aucune analyse disponible"
          description="Importez une image de chantier pour démarrer l'analyse automatique."
          action={<button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm">Analyser une image</button>}
        />
      ) : visibleAnalyses.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-8 h-8" />}
          title="Aucun résultat pour ces filtres"
          description="Ajustez le type d'analyse, le projet ou le statut pour retrouver des images."
          action={<button onClick={resetFilters} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted/50">Réinitialiser les filtres</button>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleAnalyses.map(analysis => {
            const analysisReviews = reviews.filter(r => r.analysisId === analysis.id);
            return (
              <AnalysisCard
                key={analysis.id}
                analysis={analysis}
                projectName={projectName(analysis.projectId)}
                reviewedCount={analysis.detections.filter((_, i) => analysisReviews.some(r => r.detectionIndex === i)).length}
                incidentCount={analysisReviews.filter(r => r.incidentReference).length}
                reanalyzing={reanalyzingId === analysis.id}
                onOpen={() => { setOpenId(analysis.id); setIncidentIndex(null); setHoverIndex(null); }}
                onReanalyze={() => handleReanalyze(analysis.id)}
                onDelete={() => setDeleteId(analysis.id)}
              />
            );
          })}
        </div>
      )}

      <Dialog open={openId !== null} onOpenChange={open => { if (!open) { setOpenId(null); setIncidentIndex(null); } }}>
        {openAnalysis && (
          <DialogContent className="max-w-4xl gap-0 p-0 overflow-hidden">
            <div className="flex items-start justify-between gap-3 p-5 pb-4 border-b border-border pr-14">
              <div className="min-w-0">
                <DialogTitle className="truncate text-base">{openAnalysis.imageName}</DialogTitle>
                <DialogDescription className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className={cn('px-1.5 py-0.5 rounded-full border', TYPE_COLORS[openAnalysis.analysisType])}>
                    {TYPE_LABELS[openAnalysis.analysisType]}
                  </span>
                  <span className={cn('px-1.5 py-0.5 rounded-full border', STATUS_META[openAnalysis.status].className)}>
                    {STATUS_META[openAnalysis.status].label}
                  </span>
                  <span>{projectName(openAnalysis.projectId)}</span>
                  <span>{new Date(openAnalysis.uploadedAt).toLocaleString('fr-FR')}</span>
                </DialogDescription>
              </div>
              {openAnalysis.status === 'completed' && <SafetyScoreBadge score={openAnalysis.safetyScore} />}
            </div>

            <div className="p-5 pt-4 max-h-[70vh] overflow-y-auto space-y-4">
              {openAnalysis.status === 'failed' ? (
                <div className="space-y-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
                  <p className="text-xs text-destructive flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> {openAnalysis.notes ?? 'Analyse échouée.'}
                  </p>
                  {!API_MODE && (
                    <button
                      onClick={() => handleReanalyze(openAnalysis.id)}
                      disabled={!canUse || reanalyzingId === openAnalysis.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-60"
                    >
                      {reanalyzingId === openAnalysis.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      Relancer l'analyse
                    </button>
                  )}
                </div>
              ) : openAnalysis.status === 'processing' ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analyse en file d'attente — les détections apparaîtront ici.
                </p>
              ) : (
                <>
                  <div className="grid lg:grid-cols-2 gap-4">
                    <div className="relative rounded-xl overflow-hidden border border-border bg-muted/20">
                      <img src={resolveImageSrc(openAnalysis.imageUrl)} alt={openAnalysis.imageName} className="w-full block" />
                      <BboxOverlay detections={openAnalysis.detections} activeIndex={hoverIndex} reviewOf={index => reviewIndex.get(keyOf(openAnalysis.id, index))} />
                    </div>
                    <div className="space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {API_MODE
                          ? `Détections FastAPI (${openAnalysis.detections.length})`
                          : `Validation humaine (${openAnalysis.detections.length} détection(s))`}
                      </p>
                      {API_MODE && (
                        <p className="text-[10px] text-muted-foreground">
                          La validation humaine et la déclaration d'incident ne sont pas exposées par FastAPI : liste en lecture seule.
                        </p>
                      )}
                      {openAnalysis.detections.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {API_MODE
                            ? 'Aucune détection renvoyée par le service FastAPI.'
                            : 'Aucune détection renvoyée par le moteur de démonstration.'}
                        </p>
                      ) : openAnalysis.detections.map((det, index) => {
                        const review = reviewIndex.get(keyOf(openAnalysis.id, index));
                        return (
                          <div
                            key={index}
                            onMouseEnter={() => setHoverIndex(index)}
                            onMouseLeave={() => setHoverIndex(null)}
                            className={cn('rounded-xl border p-3 space-y-2 transition-colors', det.bbox ? 'cursor-pointer' : '', hoverIndex === index ? 'border-primary/40 bg-primary/5' : 'border-border')}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-medium flex items-center gap-1.5">
                                  {det.label}
                                  {isRisky(det.label) && <ShieldAlert className="w-3 h-3 text-destructive flex-shrink-0" />}
                                </p>
                                <p className="text-[10px] text-muted-foreground mt-0.5">
                                  Confiance {Math.round(det.confidence * 100)} % · {det.bbox ? `zone localisée (${det.bbox[0]}, ${det.bbox[1]})` : 'zone non localisée'}
                                </p>
                              </div>
                              {review
                                ? <ReviewBadge status={review.status} />
                                : API_MODE
                                  ? <span className="text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap bg-muted/50 text-muted-foreground border-border">Lecture seule</span>
                                  : <span className="text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap bg-yellow-500/10 text-yellow-400 border-yellow-500/20">À valider</span>}
                            </div>
                            {review && (
                              <p className="text-[10px] text-muted-foreground">
                                Revu par {review.reviewedById === user?.id ? reviewerName : review.reviewedById} le {new Date(review.reviewedAt).toLocaleDateString('fr-FR')}
                                {review.incidentReference && ` · incident ${review.incidentReference}`}
                              </p>
                            )}
                            {!API_MODE && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  onClick={() => handleReview(openAnalysis, index, det, 'accepted')}
                                  disabled={busy || !canUse}
                                  className={cn(
                                    'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition-colors disabled:opacity-60',
                                    review?.status === 'accepted' ? 'bg-green-500/15 text-green-400 border-green-500/30' : 'border-border hover:border-green-500/40 hover:bg-green-500/5',
                                  )}
                                >
                                  <CheckCircle2 className="w-3 h-3" /> Accepter
                                </button>
                                <button
                                  onClick={() => handleReview(openAnalysis, index, det, 'rejected')}
                                  disabled={busy || !canUse}
                                  className={cn(
                                    'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition-colors disabled:opacity-60',
                                    review?.status === 'rejected' ? 'bg-muted/60 text-muted-foreground border-border' : 'border-border hover:border-muted-foreground/50 hover:bg-muted/30',
                                  )}
                                >
                                  <Ban className="w-3 h-3" /> Refuser
                                </button>
                                {review?.status === 'accepted' && isRisky(det.label) && !review.incidentReference && (
                                  <button
                                    onClick={() => openIncidentForm(index)}
                                    disabled={!canCreateIncident}
                                    className={cn(
                                      'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition-colors',
                                      incidentIndex === index ? 'bg-destructive/15 text-destructive border-destructive/30' : 'border-destructive/30 text-destructive hover:bg-destructive/10',
                                    )}
                                  >
                                    <Flag className="w-3 h-3" /> Déclarer un incident
                                  </button>
                                )}
                                {review?.incidentReference && (
                                  <button
                                    onClick={() => navigate('/incidents')}
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-[11px] text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                                  >
                                    <XCircle className="w-3 h-3" /> {review.incidentReference}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {!API_MODE && incidentIndex !== null && openAnalysis.detections[incidentIndex] && (
                    <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 space-y-3">
                      <p className="text-xs font-semibold">
                        Déclarer un incident — « {openAnalysis.detections[incidentIndex].label} »
                      </p>
                      <FieldGrid cols={2}>
                        <Field label="Projet" required>
                          <SelectInput
                            value={incidentForm.projectId}
                            options={projects.map(p => ({ value: p.id, label: p.name }))}
                            onChange={e => changeIncidentProject(e.target.value)}
                          />
                        </Field>
                        <Field label="Gravité" required>
                          <SelectInput
                            value={incidentForm.severity}
                            options={(Object.keys(SEVERITY_LABELS) as IncidentSeverity[]).map(s => ({ value: s, label: SEVERITY_LABELS[s] }))}
                            onChange={e => setIncidentForm(prev => ({ ...prev, severity: e.target.value as IncidentSeverity }))}
                          />
                        </Field>
                      </FieldGrid>
                      <Field label="Localisation" required hint="Pré-remplie depuis l'adresse du projet, modifiable si la zone est plus précise.">
                        <div className="relative">
                          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                          <TextInput
                            value={incidentForm.location}
                            onChange={e => setIncidentForm(prev => ({ ...prev, location: e.target.value }))}
                            className="pl-9"
                          />
                        </div>
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={submitIncident}
                          disabled={busy}
                          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-destructive text-destructive-foreground text-xs font-medium hover:bg-destructive/90 disabled:opacity-60"
                        >
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flag className="w-3.5 h-3.5" />}
                          Créer la fiche incident
                        </button>
                        <button
                          onClick={() => setIncidentIndex(null)}
                          className="px-3 py-2 rounded-xl border border-border text-xs text-muted-foreground hover:bg-muted/50"
                        >
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {openAnalysis.notes && openAnalysis.status === 'completed' && (
                <p className="text-[10px] text-muted-foreground italic border-t border-border pt-3">{openAnalysis.notes}</p>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={pendingUpload !== null} onOpenChange={open => { if (!open) setPendingUpload(null); }}>
        {pendingUpload && (
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{API_MODE ? "Confirmer l'analyse FastAPI" : "Confirmer l'analyse simulée"}</DialogTitle>
              <DialogDescription>
                {API_MODE ? (
                  <>
                    L'image « {pendingUpload.file.name} » sera réduite localement en miniature pour l'aperçu. Seuls son nom, son type
                    et sa taille seront envoyés à FastAPI : l'image elle-même n'est pas téléversée.
                  </>
                ) : (
                  <>
                    L'image « {pendingUpload.file.name} » sera réduite en miniature puis analysée par le moteur de démonstration.
                    Aucun modèle réel ni service distant n'est utilisé.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-xl border border-border bg-muted/20 overflow-hidden flex items-center justify-center">
              <img src={pendingUpload.imageUrl} alt="Aperçu de l'image à analyser" className="max-h-64 w-full object-contain" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">
                {analysisType ? TYPE_LABELS[analysisType] : ''} · {projectName(uploadProjectId)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPendingUpload(null)}
                  className="px-3 py-2 rounded-xl border border-border text-xs text-muted-foreground hover:bg-muted/50"
                >
                  Annuler
                </button>
                <button
                  onClick={() => void confirmUpload()}
                  disabled={uploading}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-60"
                >
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  {API_MODE ? "Lancer l'analyse FastAPI" : "Lancer l'analyse simulée"}
                </button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={open => { if (!open) setDeleteId(null); }}
        variant="destructive"
        title={API_MODE ? "Retirer cette analyse ?" : "Supprimer cette analyse ?"}
        description={API_MODE
          ? "L'aperçu et ses détections seront retirés de cette session navigateur : FastAPI n'expose pas d'endpoint de suppression et aucune donnée distante n'est modifiée."
          : "L'analyse, sa miniature et ses revues locales seront retirées du jeu de démonstration. Cette action libère une place dans le quota."}
        confirmLabel={API_MODE ? "Retirer l'aperçu" : "Supprimer l'analyse"}
        cancelLabel="Annuler"
        onConfirm={confirmDelete}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        variant="destructive"
        title="Déclarer un incident depuis cette détection ?"
        description={
          <>
            Une fiche incident réelle sera créée dans le jeu de démonstration : gravité{' '}
            <strong>{SEVERITY_LABELS[incidentForm.severity]}</strong>, localisation <strong>{incidentForm.location || '—'}</strong>, projet{' '}
            <strong>{projectName(incidentForm.projectId)}</strong>. Vous pourrez ensuite la compléter depuis l'écran Incidents.
          </>
        }
        confirmLabel="Créer l'incident"
        cancelLabel="Annuler"
        onConfirm={createIncident}
      />
    </DashboardLayout>
  );
}
