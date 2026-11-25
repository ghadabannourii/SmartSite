import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2, ChevronRight, Clock, Database, FileSearch, FileText, History,
  Loader2, Search, Trash2, Upload,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import {
  aiMockService, type RagHistoryEntry, type RagKnowledgeResponse,
} from '@/services/mock/ai.mock-service';
import type { RagCategory, RagFilters, RagSourceType } from '@/services/mock/rag.mock';
import { projectsMockService } from '@/services/mock/projects.mock-service';
import { aiApiService, aiErrorMessage } from '@/services/api/ai.api-service';
import { isApiMode } from '@/lib/auth-config';
import { projectsService } from '@/services/projects.service';
import { useAuthStore } from '@/stores/auth-store';
import type { Project, RagDocument } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const STATUS_STEPS: RagDocument['status'][] = ['UPLOADED', 'PROCESSING', 'CHUNKING', 'EMBEDDING', 'INDEXED'];
const API_MODE = isApiMode();

const API_CATEGORY_LABELS: Record<string, string> = {
  general: 'Général', qualite: 'Qualité', technique: 'Technique', qhse: 'QHSE',
  achats: 'Achats', contrat: 'Contrat', planning: 'Planning', materiaux: 'Matériaux',
};

function ProcessingPipeline({ status }: { status: RagDocument['status'] }) {
  const currentIdx = STATUS_STEPS.indexOf(status);
  const isFailed = status === 'FAILED';
  return (
    <div className="flex items-center gap-1">
      {STATUS_STEPS.map((step, i) => {
        const done = currentIdx > i;
        const active = currentIdx === i;
        return (
          <div key={step} className="flex items-center gap-1">
            <div className={cn(
              'w-2 h-2 rounded-full transition-colors',
              isFailed ? 'bg-destructive' : done ? 'bg-green-400' : active ? 'bg-yellow-400 animate-pulse' : 'bg-muted',
            )} />
            {i < STATUS_STEPS.length - 1 && <div className={cn('w-3 h-px', done ? 'bg-green-400' : 'bg-muted')} />}
          </div>
        );
      })}
      <span className="text-[10px] text-muted-foreground ml-1">{status === 'FAILED' ? 'Échec' : status}</span>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

const toggle = <T extends string>(list: T[], value: T): T[] =>
  list.includes(value) ? list.filter(item => item !== value) : [...list, value];

export default function RAG() {
  const { user } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<'library' | 'search'>('library');

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [response, setResponse] = useState<RagKnowledgeResponse | null>(null);
  const [history, setHistory] = useState<RagHistoryEntry[]>([]);
  const [apiStats, setApiStats] = useState<{ documents: number; chunks: number; searches: number } | null>(null);
  const [topK, setTopK] = useState(5);
  // Les filtres locaux restent vides en mode API : FastAPI ne les prend pas en charge.
  const [categories, setCategories] = useState<string[]>([]);
  const [sourceTypes, setSourceTypes] = useState<string[]>([]);
  const [projectId, setProjectId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const demoStats = API_MODE ? null : aiMockService.ragStats();
  const passages = API_MODE ? [] : aiMockService.ragPassages();
  const categoryLabels: Record<string, string> = API_MODE
    ? Object.fromEntries(documents.map(d => [d.type, API_CATEGORY_LABELS[d.type] ?? d.type]))
    : (demoStats?.categoryLabels as Record<RagCategory, string>) ?? {};
  const sourceTypeOptions = API_MODE
    ? []
    : Array.from(new Set(passages.map(p => p.sourceType)));

  const load = useCallback(async () => {
    try {
      if (API_MODE) {
        const [docs, stats, projectList, entries] = await Promise.all([
          aiApiService.listRagDocuments(),
          aiApiService.ragStats(),
          projectsService.getAll(),
          aiApiService.listRagHistory(),
        ]);
        setDocuments(docs);
        setApiStats(stats);
        setProjects(projectList);
        setHistory(entries);
        return;
      }
      const [docs, projectList] = await Promise.all([
        aiMockService.listDocuments(),
        projectsMockService.getAll(),
      ]);
      setDocuments(docs);
      setProjects(projectList);
      if (user) setHistory(await aiMockService.listSearchHistory(user.id));
    } catch (error) {
      if (!API_MODE) throw error;
      // Aucun repli démo en cas de 401/403 ou d'erreur FastAPI.
      toast.error(aiErrorMessage(error, 'Chargement de la base documentaire impossible.'));
      setDocuments([]);
      setApiStats(null);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  // Refresh the simulated pipeline state while documents are being indexed.
  // FastAPI ne fait pas évoluer le statut côté client : pas de polling en mode API.
  useEffect(() => {
    if (API_MODE) return;
    const processing = documents.some(d => ['UPLOADED', 'PROCESSING', 'CHUNKING', 'EMBEDDING'].includes(d.status));
    if (!processing) return;
    const timer = setInterval(() => { load(); }, 3000);
    return () => clearInterval(timer);
  }, [documents, load]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      if (API_MODE) {
        // FastAPI n'a pas d'endpoint binaire : seul le texte est indexable.
        const isText = /\.txt$/i.test(file.name) || /\.md$/i.test(file.name) || file.type.startsWith('text/');
        if (!isText) {
          toast.error('En mode API, seuls les fichiers texte (.txt, .md) peuvent être indexés (aucun extracteur PDF/DOCX).');
          return;
        }
        const content = await file.text();
        if (content.trim().length < 10) {
          toast.error('Le document doit contenir au moins 10 caractères pour être indexé.');
          return;
        }
        const doc = await aiApiService.addRagDocument({
          title: file.name,
          content,
          category: 'general',
          ...(projectId ? { projectId } : {}),
        });
        toast.success(`${file.name} indexé par FastAPI (${doc.chunks ?? 0} fragment(s))`);
        await load();
        return;
      }
      await aiMockService.uploadDocument({
        name: file.name,
        type: file.type || 'application/pdf',
        size: file.size,
        uploadedById: user.id,
      });
      toast.success(`${file.name} importé — indexation locale simulée en cours`);
      await load();
    } catch (error) {
      toast.error(API_MODE
        ? aiErrorMessage(error, 'Indexation FastAPI impossible.')
        : 'Erreur lors de l\'import du document');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      if (API_MODE) await aiApiService.deleteRagDocument(id);
      else await aiMockService.deleteDocument(id);
      toast.success(`${name} supprimé`);
      await load();
    } catch (error) {
      if (!API_MODE) throw error;
      toast.error(aiErrorMessage(error, 'Suppression impossible.'));
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      if (API_MODE) {
        const searchResponse = await aiApiService.searchRag({
          query: searchQuery,
          topK,
          ...(projectId ? { projectId } : {}),
        });
        setResponse(searchResponse);
        setHistory(await aiApiService.listRagHistory());
        return;
      }
      const filters: RagFilters = {
        categories: categories as RagCategory[], sourceTypes: sourceTypes as RagSourceType[],
        projectIds: projectId ? [projectId] : [],
        ...(from ? { from } : {}), ...(to ? { to } : {}),
      };
      const searchResponse = await aiMockService.searchKnowledge({
        query: searchQuery, topK, filters, userId: user?.id,
      });
      setResponse(searchResponse);
      if (user) setHistory(await aiMockService.listSearchHistory(user.id));
    } catch (error) {
      toast.error(API_MODE
        ? aiErrorMessage(error, 'Recherche FastAPI impossible.')
        : error instanceof Error ? error.message : 'Recherche impossible');
    } finally {
      setSearching(false);
    }
  };

  const clearHistory = async () => {
    if (API_MODE) {
      toast.info('L\'historique est conservé par FastAPI : aucun endpoint ne permet de l\'effacer.');
      return;
    }
    if (!user) return;
    await aiMockService.clearSearchHistory(user.id);
    setHistory([]);
    toast.success('Historique de recherche effacé');
  };

  const indexedCount = documents.filter(d => d.status === 'INDEXED').length;
  const totalChunks = documents.filter(d => d.status === 'INDEXED').reduce((s, d) => s + (d.chunks ?? 0), 0);
  const totalTokens = documents.filter(d => d.status === 'INDEXED').reduce((s, d) => s + (d.tokens ?? 0), 0);

  return (
    <DashboardLayout>
      <PageHeader
        title="Document Intelligence (RAG)"
        subtitle={API_MODE
          ? 'Corpus et recherche lexicale servis par FastAPI — aucun moteur vectoriel'
          : 'Recherche lexicale simulée dans une base documentaire locale — aucun moteur vectoriel'}
        icon={<FileSearch className="w-5 h-5" />}
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={API_MODE ? '.txt,.md,text/plain' : '.pdf,.docx,.txt'}
              onChange={handleUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? 'Import...' : 'Importer document'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Documents" value={documents.length} icon={<FileText className="w-5 h-5" />} color="primary" />
        <StatCard title="Indexés" value={indexedCount} icon={<Database className="w-5 h-5" />} color="blue" />
        <StatCard
          title={API_MODE ? 'Fragments indexés (API)' : 'Fragments simulés'}
          value={API_MODE ? (apiStats?.chunks ?? 0).toLocaleString('fr-FR') : totalChunks.toLocaleString('fr-FR')}
          icon={<FileSearch className="w-5 h-5" />}
          color="cyan"
        />
        <StatCard
          title={API_MODE ? 'Recherches (API)' : 'Passages du corpus'}
          value={API_MODE ? (apiStats?.searches ?? 0).toLocaleString('fr-FR') : passages.length}
          icon={<Database className="w-5 h-5" />}
          color="purple"
        />
      </div>

      <div className="flex items-center gap-1 mb-5 glass-card p-1 w-fit rounded-xl">
        {([
          { key: 'library' as const, label: `Bibliothèque (${documents.length})`, icon: <FileText className="w-3.5 h-3.5" /> },
          { key: 'search' as const, label: 'Recherche lexicale', icon: <Search className="w-3.5 h-3.5" /> },
        ]).map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn('px-4 py-2 text-xs rounded-lg transition-colors flex items-center gap-1.5',
              activeTab === tab.key ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground')}
          >
            {tab.icon}{tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'library' && (
        <div className="space-y-2">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => <div key={i} className="glass-card h-16 animate-pulse" />)
          ) : documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-8 h-8" />}
              title="Aucun document importé"
              description={API_MODE
                ? 'Importez un fichier texte pour l’indexer via FastAPI.'
                : 'Importez vos documents pour activer la recherche locale simulée.'}
              action={<button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm">Importer</button>}
            />
          ) : (
            documents.map(doc => (
              <div key={doc.id} className="glass-card p-4 flex items-center gap-3">
                <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-bold', doc.status === 'INDEXED' ? 'bg-green-500/10 text-green-400' : doc.status === 'FAILED' ? 'bg-destructive/10 text-destructive' : 'bg-yellow-500/10 text-yellow-400')}>
                  <FileText className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.name}</p>
                  <div className="flex items-center gap-3 mt-1 flex-wrap">
                    <ProcessingPipeline status={doc.status} />
                    <span className="text-[10px] text-muted-foreground">{formatSize(doc.size)}</span>
                    {doc.chunks && <span className="text-[10px] text-muted-foreground">{doc.chunks} fragments</span>}
                    {doc.tokens && <span className="text-[10px] text-muted-foreground">{doc.tokens.toLocaleString('fr-FR')} tokens simulés</span>}
                    {doc.error && <span className="text-[10px] text-destructive">{doc.error}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <StatusBadge status={doc.status} size="sm" />
                  <button onClick={() => handleDelete(doc.id, doc.name)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive" title="Supprimer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
          <p className="text-[11px] text-muted-foreground px-1">
            {API_MODE
              ? `Corpus FastAPI : ${documents.length} document(s), ${apiStats?.chunks ?? 0} fragment(s). L'indexation est une simulation lexicale déterministe.`
              : `Le corpus de démonstration contient ${passages.length} passages répartis sur ${demoStats?.documents ?? 0} documents. L'indexation affichée est une simulation locale déterministe.`}
          </p>
        </div>
      )}

      {activeTab === 'search' && (
        <div className="space-y-4">
          <div className="glass-card p-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSearch()}
                  placeholder="Rechercher dans le corpus… ex: résistance béton C25/30"
                  className="w-full h-10 pl-9 pr-4 rounded-xl bg-muted/40 border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
              </div>
              <button
                onClick={handleSearch}
                disabled={searching || !searchQuery.trim()}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center gap-2"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Rechercher
              </button>
            </div>

            <div className={cn('grid gap-3', API_MODE ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4')}>
              {!API_MODE && (
                <>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Catégories</p>
                    <div className="flex flex-wrap gap-1">
                      {(Object.entries(categoryLabels) as Array<[RagCategory, string]>).map(([key, label]) => (
                        <button key={key} onClick={() => setCategories(prev => toggle(prev, key))}
                          className={cn('text-[10px] px-2 py-1 rounded-full border transition-colors',
                            categories.includes(key) ? 'bg-primary/15 border-primary/30 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Type de source</p>
                    <div className="flex flex-wrap gap-1">
                      {sourceTypeOptions.map(type => (
                        <button key={type} onClick={() => setSourceTypes(prev => toggle(prev, type as RagSourceType))}
                          className={cn('text-[10px] px-2 py-1 rounded-full border transition-colors',
                            sourceTypes.includes(type as RagSourceType) ? 'bg-primary/15 border-primary/30 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}>
                          {type}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              <div className="space-y-2">
                <select value={projectId} onChange={e => setProjectId(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs">
                  <option value="">Tous les chantiers</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
                </select>
                <input type="number" min={1} max={10} value={topK} onChange={e => setTopK(Math.max(1, Math.min(10, Number(e.target.value))))}
                  className="w-full h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs" title="Nombre de passages" />
              </div>
              {!API_MODE && (
                <div className="space-y-2">
                  <input type="date" value={from} onChange={e => setFrom(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs" title="Date de début" />
                  <input type="date" value={to} onChange={e => setTo(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl bg-muted/40 border border-border text-xs" title="Date de fin" />
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {API_MODE
                ? `Moteur : ${response?.meta.engine ?? 'FastAPI · simulation-lexicale'} — seuls le projet et le nombre de passages sont transmis à l'API.`
                : `Moteur : ${response?.meta.engine ?? 'scoring lexical local (TF-IDF + couverture + fraîcheur)'} — simulation déterministe, sans embeddings ni service distant.`}
            </p>
          </div>

          {response && (
            <div className="glass-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-primary" /> {API_MODE ? 'Réponse synthétisée (FastAPI)' : 'Réponse synthétisée (simulation)'}</h3>
                <span className="text-[10px] text-muted-foreground">
                  {response.results.length} passage(s) · {response.meta.tookMs} ms · {response.meta.filteredOut} filtré(s)
                </span>
              </div>
              <p className="text-sm text-foreground whitespace-pre-wrap">{response.answer}</p>
              {response.terms.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <span className="text-[10px] text-muted-foreground mr-1">Termes pondérés :</span>
                  {response.terms.map(term => <span key={term} className="text-[10px] px-1.5 py-0.5 rounded-full border border-border text-muted-foreground">{term}</span>)}
                </div>
              )}
            </div>
          )}

          {response && response.results.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">{response.results.length} passage(s) pour « {searchQuery} »</p>
              {response.results.map((r, i) => (
                <div key={r.passage.id} className="glass-card p-4 hover:shadow-md transition-all">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                      <span className="text-sm font-medium truncate">{r.passage.title}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${Math.round(r.relevance * 100)}%` }} />
                      </div>
                      <span className="text-[10px] text-muted-foreground">{Math.round(r.relevance * 100)}%</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground italic border-l-2 border-primary/30 pl-3 leading-relaxed">« {r.excerpt} »</p>
                  <div className="flex flex-wrap items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                    <span>📄 {r.passage.docName}</span>
                    <span>Page {r.passage.page}</span>
                    <span>{categoryLabels[r.passage.category] ?? r.passage.category}</span>
                    {r.matchedTerms.length > 0 && <span>Termes : {r.matchedTerms.join(', ')}</span>}
                    {r.passage.projectId && <span>{projects.find(p => p.id === r.passage.projectId)?.code ?? r.passage.projectId}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {response && response.results.length === 0 && (
            <EmptyState icon={<Search className="w-8 h-8" />} title="Aucun passage correspondant" description="Élargissez les filtres ou reformulez la requête." />
          )}

          {!response && (
            <div className="glass-card p-6 text-center">
              <Database className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">
                {API_MODE
                  ? 'Tapez une requête pour interroger le corpus indexé par FastAPI'
                  : 'Tapez une requête pour interroger le corpus documentaire simulé'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {['résistance béton', 'sécurité travaux en hauteur', 'procédure coffrage', 'classe d\'exposition XC2'].map(q => (
                  <button key={q} onClick={() => setSearchQuery(q)} className="text-xs px-3 py-1.5 rounded-full border border-border hover:border-primary/30 text-muted-foreground hover:text-foreground">{q}</button>
                ))}
              </div>
            </div>
          )}

          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold flex items-center gap-2"><History className="w-3.5 h-3.5" /> Historique des recherches ({history.length})</h3>
              {!API_MODE && history.length > 0 && <button onClick={clearHistory} className="text-[10px] text-muted-foreground hover:text-destructive flex items-center gap-1"><Trash2 className="w-3 h-3" /> Effacer</button>}
            </div>
            {history.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">Aucune recherche enregistrée pour votre profil.</p>
            ) : (
              <div className="divide-y divide-border/50">
                {history.slice(0, 8).map(entry => (
                  <button key={entry.id} onClick={() => { setSearchQuery(entry.query); setCategories(entry.filters.categories as RagCategory[]); setSourceTypes(entry.filters.sourceTypes as RagSourceType[]); setProjectId(entry.filters.projectIds[0] ?? ''); }}
                    className="w-full flex items-center gap-2 py-2 text-left hover:bg-muted/20">
                    <Clock className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                    <span className="text-xs truncate flex-1">{entry.query}</span>
                    <span className="text-[10px] text-muted-foreground">{entry.results} résultat(s)</span>
                    <ChevronRight className="w-3 h-3 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
