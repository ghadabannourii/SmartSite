import { useState, useEffect, useRef } from 'react';
import { Bot, Plus, Send, Loader2, Trash2, MessageSquare, Sparkles, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { aiMockService } from '@/services/mock/ai.mock-service';
import { useAuthStore } from '@/stores/auth-store';
import type { Conversation, Message, ToolCall } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

function MarkdownContent({ content }: { content: string }) {
  // Basic markdown-like rendering without external dep
  const lines = content.split('\n');
  return (
    <div className="prose prose-sm prose-invert max-w-none text-sm leading-relaxed">
      {lines.map((line, i) => {
        if (line.startsWith('## ')) return <h2 key={i} className="text-base font-bold mt-4 mb-2 text-foreground">{line.slice(3)}</h2>;
        if (line.startsWith('### ')) return <h3 key={i} className="text-sm font-bold mt-3 mb-1.5 text-foreground">{line.slice(4)}</h3>;
        if (line.startsWith('**') && line.endsWith('**')) return <p key={i} className="font-semibold text-foreground">{line.slice(2, -2)}</p>;
        if (line.startsWith('- ')) return <li key={i} className="ml-4 list-disc text-muted-foreground">{renderInline(line.slice(2))}</li>;
        if (line.startsWith('| ')) return <div key={i} className="font-mono text-xs text-muted-foreground">{line}</div>;
        if (line.trim() === '') return <br key={i} />;
        return <p key={i} className="text-muted-foreground">{renderInline(line)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  // Bold **text**
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={i} className="text-foreground font-semibold">{part.slice(2, -2)}</strong>
      : <span key={i}>{part}</span>
  );
}

function ToolCallDisplay({ toolCall }: { toolCall: ToolCall }) {
  const [expanded, setExpanded] = useState(false);
  const statusColor = toolCall.status === 'success' ? 'text-green-400' : toolCall.status === 'error' ? 'text-destructive' : 'text-yellow-400';

  return (
    <div className="my-2 border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 w-full px-3 py-2 bg-muted/20 hover:bg-muted/30 transition-colors text-left"
      >
        <div className={cn('w-4 h-4 flex-shrink-0', statusColor)}>
          {toolCall.status === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <Loader2 className="w-4 h-4 animate-spin" />}
        </div>
        <span className="text-xs font-mono text-foreground flex-1">{toolCall.name}</span>
        {toolCall.executionTime && <span className="text-[10px] text-muted-foreground">{toolCall.executionTime}ms</span>}
        {expanded ? <ChevronDown className="w-3 h-3 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 text-muted-foreground" />}
      </button>
      {expanded && (
        <div className="px-3 py-2 bg-muted/10 space-y-2">
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Paramètres</p>
            <pre className="text-[11px] font-mono text-muted-foreground bg-muted/30 p-2 rounded-lg overflow-x-auto">
              {JSON.stringify(toolCall.parameters, null, 2)}
            </pre>
          </div>
          {toolCall.result && (
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Résultat</p>
              <pre className="text-[11px] font-mono text-green-400/80 bg-muted/30 p-2 rounded-lg overflow-x-auto">
                {JSON.stringify(toolCall.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';
  return (
    <div className={cn('flex gap-3', isUser ? 'flex-row-reverse' : 'flex-row')}>
      <div className={cn(
        'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold',
        isUser ? 'bg-primary/20 text-primary' : 'bg-purple-500/20 text-purple-400'
      )}>
        {isUser ? 'Vous' : <Bot className="w-4 h-4" />}
      </div>
      <div className={cn('max-w-[80%] rounded-2xl px-4 py-3', isUser ? 'bg-primary/15 border border-primary/20 rounded-tr-sm' : 'glass-card rounded-tl-sm')}>
        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="mb-3">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Outils exécutés
            </p>
            {message.toolCalls.map(tc => <ToolCallDisplay key={tc.id} toolCall={tc} />)}
          </div>
        )}
        <MarkdownContent content={message.content} />
        <p className="text-[10px] text-muted-foreground/60 mt-2 text-right">
          {new Date(message.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  );
}

export default function AICopilot() {
  const { user } = useAuthStore();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const suggestedPrompts = aiMockService.getSuggestedPrompts();

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });

  const loadConversations = async () => {
    if (!user) return;
    const convs = await aiMockService.listConversations(user.id);
    setConversations(convs);
    if (convs.length > 0 && !activeConv) setActiveConv(convs[0]);
    setLoading(false);
  };

  useEffect(() => { loadConversations(); }, [user]);
  useEffect(() => { scrollToBottom(); }, [activeConv?.messages]);

  const createConversation = async () => {
    if (!user) return;
    const conv = await aiMockService.createConversation(user.id);
    setConversations(prev => [conv, ...prev]);
    setActiveConv(conv);
  };

  const deleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await aiMockService.deleteConversation(id);
    setConversations(prev => prev.filter(c => c.id !== id));
    if (activeConv?.id === id) setActiveConv(conversations.find(c => c.id !== id) ?? null);
    toast.success('Conversation supprimée');
  };

  const sendMessage = async (content: string) => {
    if (!content.trim() || sending) return;
    let conv = activeConv;
    if (!conv) {
      conv = await aiMockService.createConversation(user?.id ?? 'u1');
      setConversations(prev => [conv!, ...prev]);
    }

    setSending(true);
    setInput('');

    // Optimistic user message
    const tempUserMsg: Message = { id: 'temp', role: 'user', content, createdAt: new Date().toISOString() };
    setActiveConv(prev => prev ? { ...prev, messages: [...prev.messages, tempUserMsg] } : conv!);

    try {
      const { userMsg, assistantMsg } = await aiMockService.sendMessage(conv.id, content);
      const updated = await aiMockService.getConversation(conv.id);
      if (updated) {
        setActiveConv(updated);
        setConversations(prev => prev.map(c => c.id === updated.id ? updated : c));
      }
    } catch {
      toast.error('Erreur lors de l\'envoi');
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="flex h-[calc(100vh-6rem)] gap-0 glass-card overflow-hidden">
        {/* Sidebar – conversation list */}
        <div className={cn(
          'flex-shrink-0 border-r border-border flex flex-col transition-all duration-300',
          sidebarOpen ? 'w-64' : 'w-0 overflow-hidden'
        )}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold">AI Copilot</span>
            </div>
            <button onClick={createConversation} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground" title="Nouvelle conversation">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto py-2 px-2">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-12 rounded-xl bg-muted/20 animate-pulse mb-1" />)
            ) : conversations.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">Aucune conversation</p>
            ) : (
              conversations.map(conv => (
                <button
                  key={conv.id}
                  onClick={() => setActiveConv(conv)}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-left group transition-colors mb-0.5',
                    activeConv?.id === conv.id ? 'bg-primary/10 text-primary' : 'hover:bg-muted/30 text-muted-foreground'
                  )}
                >
                  <MessageSquare className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="text-xs truncate flex-1">{conv.title}</span>
                  <button
                    onClick={e => deleteConversation(conv.id, e)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-destructive transition-all"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </button>
              ))
            )}
          </div>
          <div className="px-3 py-2 border-t border-border">
            <p className="text-[9px] text-muted-foreground text-center">SmartSite AI Copilot v2.4</p>
            <p className="text-[9px] text-muted-foreground text-center">Réponses simulées – demo</p>
          </div>
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Chat header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground">
              <MessageSquare className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-purple-500/20 flex items-center justify-center">
                <Bot className="w-4 h-4 text-purple-400" />
              </div>
              <div>
                <p className="text-sm font-semibold">SmartSite AI Copilot</p>
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  <p className="text-[10px] text-muted-foreground">Prêt · GPT-4o (simulé)</p>
                </div>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!activeConv || activeConv.messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-6">
                <div className="text-center">
                  <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mx-auto mb-4 ai-pulse">
                    <Bot className="w-8 h-8 text-purple-400" />
                  </div>
                  <h2 className="font-bold text-lg mb-1">SmartSite AI Copilot</h2>
                  <p className="text-sm text-muted-foreground max-w-sm">Posez-moi n'importe quelle question sur vos projets de construction, matériaux, équipes ou incidents.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                  {suggestedPrompts.slice(0, 4).map(prompt => (
                    <button
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      className="text-left px-3 py-2.5 rounded-xl border border-border hover:border-primary/30 hover:bg-primary/5 text-xs text-muted-foreground hover:text-foreground transition-all"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeConv.messages.map(msg => <MessageBubble key={msg.id} message={msg} />)
            )}
            {sending && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-purple-400" />
                </div>
                <div className="glass-card rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
                  <div className="flex gap-1">
                    {[0, 1, 2].map(i => (
                      <div key={i} className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground">Analyse en cours...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested prompts bar */}
          {activeConv && activeConv.messages.length > 0 && (
            <div className="px-4 pb-1 flex gap-2 overflow-x-auto scrollbar-none">
              {suggestedPrompts.slice(0, 3).map(p => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="flex-shrink-0 text-xs px-3 py-1.5 rounded-full border border-border hover:border-primary/30 hover:bg-primary/5 text-muted-foreground whitespace-nowrap transition-all"
                >
                  {p.slice(0, 40)}{p.length > 40 ? '...' : ''}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="p-4 border-t border-border">
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <textarea
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
                  placeholder="Posez votre question... (Entrée pour envoyer)"
                  rows={1}
                  className="w-full px-4 py-2.5 rounded-xl bg-muted/40 border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 resize-none"
                  style={{ minHeight: '44px', maxHeight: '120px' }}
                />
              </div>
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || sending}
                className="w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 disabled:opacity-40 transition-colors flex-shrink-0"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
