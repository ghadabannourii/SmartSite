import { useState, useEffect, useRef } from 'react';
import { FileSearch, Upload, Trash2, FileText, CheckCircle2, Loader2, AlertCircle, Search, Database, ChevronRight } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { aiMockService } from '@/services/mock/ai.mock-service';
import { useAuthStore } from '@/stores/auth-store';
import type { RagDocument } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const STATUS_STEPS: RagDocument['status'][] = ['UPLOADED', 'PROCESSING', 'CHUNKING', 'EMBEDDING', 'INDEXED'];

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
              isFailed ? 'bg-destructive' : done ? 'bg-green-400' : active ? 'bg-yellow-400 animate-pulse' : 'bg-muted'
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

const MOCK_SEARCH_RESULTS = [
  { title: 'CCTP Lot 1 – Les Pins', excerpt: 'Les fondations profondes devront être réalisées conformément aux prescriptions du rapport géotechnique référence GEO-2024-042...', relevance: 0.94, doc: 'CCTP_Lot1_Les_Pins_2024.pdf', page: 18 },
  { title: 'Norme NF EN 206 – Béton', excerpt: 'La classe d\'exposition XC2 correspond à un environnement humide, rarément sec. Les ouvrages en contact avec le sol ou l\'eau...', relevance: 0.87, doc: 'Norme_NF_EN_206_Beton.pdf', page: 45 },
  { title: 'Notice Technique SOTUBEMA', excerpt: 'Le superplastifiant HRWR doit être incorporé après au moins 50% de l\'eau de gâchage. Ne jamais mélanger avec d\'autres adjuvants...', relevance: 0.81, doc: 'Notice_Technique_Adjuvants_SOTUBEMA.pdf', page: 7 },
];

export default function RAG() {
  const { user } = useAuthStore();
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<typeof MOCK_SEARCH_RESULTS>([]);
  const [searching, setSearching] = useState(false);
  const [activeTab, setActiveTab] = useState<'library' | 'search'>('library');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    const docs = await aiMockService.listDocuments();
    setDocuments(docs);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Poll for status changes on processing docs
  useEffect(() => {
    const processing = documents.some(d => ['UPLOADED', 'PROCESSING', 'CHUNKING', 'EMBEDDING'].includes(d.status));
    if (!processing) return;
    const timer = setInterval(() => { load(); }, 3000);
    return () => clearInterval(timer);
  }, [documents]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      await aiMockService.uploadDocument({
        name: file.name,
        type: file.type || 'application/pdf',
        size: file.size,
        uploadedById: user.id,
      });
      toast.success(`${file.name} téléchargé — traitement en cours`);
      load();
    } catch {
      toast.error('Erreur lors du téléchargement');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string, name: string) => {
    await aiMockService.deleteDocument(id);
    toast.success(`${name} supprimé`);
    load();
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    await new Promise(r => setTimeout(r, 800));
    setSearchResults(MOCK_SEARCH_RESULTS.filter(r =>
      r.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.title.toLowerCase().includes(searchQuery.toLowerCase())
    ).length > 0 ? MOCK_SEARCH_RESULTS : MOCK_SEARCH_RESULTS.slice(0, 2));
    setSearching(false);
  };

  const indexedCount = documents.filter(d => d.status === 'INDEXED').length;
  const totalChunks = documents.filter(d => d.status === 'INDEXED').reduce((s, d) => s + (d.chunks ?? 0), 0);
  const totalTokens = documents.filter(d => d.status === 'INDEXED').reduce((s, d) => s + (d.tokens ?? 0), 0);

  return (
    <DashboardLayout>
      <PageHeader
        title="Document Intelligence (RAG)"
        subtitle="Recherche sémantique dans vos documents de construction"
        icon={<FileSearch className="w-5 h-5" />}
        actions={
          <>
            <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt" onChange={handleUpload} className="hidden" />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? 'Téléchargement...' : 'Importer document'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Documents" value={documents.length} icon={<FileText className="w-5 h-5" />} color="primary" />
        <StatCard title="Indexés" value={indexedCount} icon={<Database className="w-5 h-5" />} color="blue" />
        <StatCard title="Fragments" value={totalChunks.toLocaleString()} icon={<FileSearch className="w-5 h-5" />} color="cyan" />
        <StatCard title="Tokens" value={(totalTokens / 1000).toFixed(0) + ' K'} icon={<Database className="w-5 h-5" />} color="purple" />
      </div>

      <div className="flex items-center gap-1 mb-5 glass-card p-1 w-fit rounded-xl">
        {(['library', 'search'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn('px-4 py-2 text-xs rounded-lg transition-colors', activeTab === tab ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground hover:text-foreground')}
          >
            {tab === 'library' ? `Bibliothèque (${documents.length})` : 'Recherche sémantique'}
          </button>
        ))}
      </div>

      {activeTab === 'library' && (
        <div className="space-y-2">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => <div key={i} className="glass-card h-16 animate-pulse" />)
          ) : documents.length === 0 ? (
            <EmptyState icon={<FileText className="w-8 h-8" />} title="Aucun document importé" description="Importez vos documents pour activer la recherche intelligente." action={<button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm">Importer</button>} />
          ) : (
            documents.map(doc => (
              <div key={doc.id} className="glass-card p-4 flex items-center gap-3">
                <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-bold', doc.status === 'INDEXED' ? 'bg-green-500/10 text-green-400' : doc.status === 'FAILED' ? 'bg-destructive/10 text-destructive' : 'bg-yellow-500/10 text-yellow-400')}>
                  <FileText className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.name}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <ProcessingPipeline status={doc.status} />
                    <span className="text-[10px] text-muted-foreground">{formatSize(doc.size)}</span>
                    {doc.chunks && <span className="text-[10px] text-muted-foreground">{doc.chunks} fragments</span>}
                    {doc.error && <span className="text-[10px] text-destructive">{doc.error}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <StatusBadge status={doc.status} size="sm" />
                  <button onClick={() => handleDelete(doc.id, doc.name)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'search' && (
        <div className="space-y-4">
          <div className="glass-card p-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSearch()}
                  placeholder="Recherche sémantique dans vos documents... ex: résistance béton C25/30"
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
            <p className="text-xs text-muted-foreground mt-2">
              Recherche vectorielle dans {indexedCount} documents indexés ({totalChunks.toLocaleString()} fragments)
            </p>
          </div>

          {searchResults.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">{searchResults.length} résultats pour « {searchQuery} »</p>
              {searchResults.map((r, i) => (
                <div key={i} className="glass-card p-4 hover:shadow-md transition-all">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                      <span className="text-sm font-medium">{r.title}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div className="flex items-center gap-1">
                        <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${r.relevance * 100}%` }} />
                        </div>
                        <span className="text-[10px] text-muted-foreground">{Math.round(r.relevance * 100)}%</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground italic border-l-2 border-primary/30 pl-3 leading-relaxed">"{r.excerpt}"</p>
                  <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                    <span>📄 {r.doc}</span>
                    <span>Page {r.page}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {searchResults.length === 0 && searchQuery && !searching && (
            <EmptyState icon={<Search className="w-8 h-8" />} title="Aucun résultat" description="Essayez une autre requête ou importez plus de documents." />
          )}

          {!searchQuery && (
            <div className="glass-card p-6 text-center">
              <Database className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Tapez une requête pour rechercher dans vos documents</p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {['résistance béton', 'sécurité travaux en hauteur', 'procédure coffrage', 'classe d\'exposition XC2'].map(q => (
                  <button key={q} onClick={() => { setSearchQuery(q); }} className="text-xs px-3 py-1.5 rounded-full border border-border hover:border-primary/30 text-muted-foreground hover:text-foreground">{q}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
