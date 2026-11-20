// ============================================================
// SmartSite AI – Notifications mock service
// Bell notifications + persisted client portal messaging thread.
// ============================================================
import type { Notification } from '@/types';
import { MOCK_NOTIFICATIONS } from '@/mocks/notifications.mock';
import { sleep, storageGet, storageSet, generateId } from './storage.service';
import { projectsMockService } from './projects.mock-service';
import { usersMockService } from './users.mock-service';
import type { UserRole } from '@/types';

const KEY = 'notifications';
const THREAD_KEY = 'portal_threads';
const MSG_KEY = 'portal_messages';
const DAY = 86_400_000;

function getNotifications(): Notification[] {
  return storageGet<Notification[]>(KEY, MOCK_NOTIFICATIONS, value => Array.isArray(value));
}
function save(d: Notification[]): void { storageSet(KEY, d); }
const isForUser = (notification: Notification, userId: string): boolean => notification.userId === userId;

// ─── Portail client : messagerie ───────────────────────────────
export type PortalAuthorRole = 'client' | 'manager';

export interface PortalAttachment {
  name: string;
  size: number;
  kind: string;
}

export interface PortalMessage {
  id: string;
  threadId: string;
  clientId: string;
  projectId?: string;
  authorRole: PortalAuthorRole;
  authorId: string;
  authorName: string;
  authorJobTitle?: string;
  body: string;
  createdAt: string;
  /** User ids that already opened the message. */
  readBy: string[];
  attachment?: PortalAttachment;
  /** The demo keeps attachment metadata only: no file is uploaded anywhere. */
  attachmentSimulated?: boolean;
}

export interface PortalThread {
  id: string;
  clientId: string;
  subject: string;
  projectId?: string;
  projectName?: string;
  category: 'question' | 'suivi' | 'document' | 'facturation';
  createdAt: string;
  lastActivityAt: string;
  closed: boolean;
}

export interface PortalThreadDetail {
  thread: PortalThread;
  messages: PortalMessage[];
  unreadCount: number;
}

const getThreads = (): PortalThread[] => storageGet<PortalThread[]>(THREAD_KEY, [], value => Array.isArray(value));
const saveThreads = (t: PortalThread[]): void => storageSet(THREAD_KEY, t);
const getMessages = (): PortalMessage[] => storageGet<PortalMessage[]>(MSG_KEY, [], value => Array.isArray(value));
const saveMessages = (m: PortalMessage[]): void => storageSet(MSG_KEY, m);

/** Seeds the two demo conversations the first time the portal messaging is opened. */
async function ensurePortalThreads(clientId: string): Promise<void> {
  if (getThreads().some(t => t.clientId === clientId)) return;
  const now = Date.now();
  const projects = (await projectsMockService.getAll()).filter(p => p.clientId === clientId);
  const first = projects[0];
  const second = projects[1];

  const threads: PortalThread[] = [];
  const messages: PortalMessage[] = [];

  if (first) {
    const t: PortalThread = {
      id: 'thr_portal_1', clientId,
      subject: `Réserves sur la dalle du niveau 6 – ${first.name.split('–')[1]?.trim() ?? first.code}`,
      projectId: first.id, projectName: first.name, category: 'suivi',
      createdAt: new Date(now - 6 * DAY).toISOString(),
      lastActivityAt: new Date(now - 4 * 3_600_000).toISOString(),
      closed: false,
    };
    threads.push(t);
    messages.push(
      {
        id: 'pmg_1', threadId: t.id, clientId, projectId: first.id, authorRole: 'client',
        authorId: 'u7', authorName: 'Tarek Chaabane', authorJobTitle: 'Directeur Immobilier',
        body: 'Bonjour, notre bureau de contrôle a relevé une non-conformité sur la sous-face de la dalle du niveau 6. Quel est votre plan d\'action et l\'impact sur la date de réception ?',
        createdAt: new Date(now - 6 * DAY).toISOString(), readBy: ['u7', 'u3'],
      },
      {
        id: 'pmg_2', threadId: t.id, clientId, projectId: first.id, authorRole: 'manager',
        authorId: 'u3', authorName: 'Nadia Bouazizi', authorJobTitle: 'Directrice de Projets',
        body: 'Bonjour, la zone est mise en sécurité. Une expertise contradictoire est planifiée avec le BET structure, puis reprise par sciage et béton fibré. Nous vous transmettons le PV avant de statuer sur le délai.',
        createdAt: new Date(now - 5 * DAY).toISOString(), readBy: ['u7', 'u3'],
      },
      {
        id: 'pmg_3', threadId: t.id, clientId, projectId: first.id, authorRole: 'manager',
        authorId: 'u3', authorName: 'Nadia Bouazizi', authorJobTitle: 'Directrice de Projets',
        body: 'PV d\'expertise contradictoire joint : reprise confirmée sur 12 m², sans impact sur les niveaux supérieurs. La date de réception provisoire reste maintenue.',
        createdAt: new Date(now - 4 * 3_600_000).toISOString(), readBy: ['u3'],
        attachment: { name: 'PV_Expertise_Dalle_N6.pdf', size: 486_300, kind: 'application/pdf' },
        attachmentSimulated: true,
      },
    );
  }

  if (second) {
    const t: PortalThread = {
      id: 'thr_portal_2', clientId,
      subject: `Calendrier des situations de travaux – ${second.name.split('–')[1]?.trim() ?? second.code}`,
      projectId: second.id, projectName: second.name, category: 'facturation',
      createdAt: new Date(now - 21 * DAY).toISOString(),
      lastActivityAt: new Date(now - 9 * DAY).toISOString(),
      closed: true,
    };
    threads.push(t);
    messages.push(
      {
        id: 'pmg_4', threadId: t.id, clientId, projectId: second.id, authorRole: 'client',
        authorId: 'u7', authorName: 'Tarek Chaabane', authorJobTitle: 'Directeur Immobilier',
        body: 'Merci de nous confirmer le calendrier des situations de travaux en vue de la réception provisoire.',
        createdAt: new Date(now - 21 * DAY).toISOString(), readBy: ['u7', 'u8'],
      },
      {
        id: 'pmg_5', threadId: t.id, clientId, projectId: second.id, authorRole: 'manager',
        authorId: 'u8', authorName: 'Yassine Trabelsi', authorJobTitle: 'Chargé d\'Affaires',
        body: 'Calendrier validé : situation n°14 le 25 du mois, levée des réserves sous 30 jours, réception provisoire le 30/09. Fil clos — ouvrez une nouvelle conversation si besoin.',
        createdAt: new Date(now - 9 * DAY).toISOString(), readBy: ['u7', 'u8'],
      },
    );
  }

  saveThreads([...getThreads(), ...threads]);
  saveMessages([...getMessages(), ...messages]);
}

export const notificationsMockService = {
  async list(userId: string, unreadOnly = false): Promise<Notification[]> {
    await sleep(200);
    let data = getNotifications().filter(n => isForUser(n, userId));
    if (unreadOnly) data = data.filter(n => !n.read);
    return data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async getUnreadCount(userId: string): Promise<number> {
    await sleep(100);
    return getNotifications().filter(n => isForUser(n, userId) && !n.read).length;
  },

  async markAsRead(id: string, userId?: string): Promise<void> {
    await sleep(200);
    save(getNotifications().map(n => n.id === id && (!userId || isForUser(n, userId)) ? { ...n, read: true } : n));
  },

  async markAsUnread(id: string, userId?: string): Promise<void> {
    await sleep(200);
    save(getNotifications().map(n => n.id === id && (!userId || isForUser(n, userId)) ? { ...n, read: false } : n));
  },

  async markAllAsRead(userId: string): Promise<void> {
    await sleep(300);
    save(getNotifications().map(n => isForUser(n, userId) ? { ...n, read: true } : n));
  },

  async deleteAll(userId: string): Promise<void> {
    await sleep(300);
    save(getNotifications().filter(n => !isForUser(n, userId)));
  },

  async delete(id: string, userId?: string): Promise<void> {
    await sleep(200);
    save(getNotifications().filter(n => n.id !== id || (userId && !isForUser(n, userId))));
  },

  async push(notification: Omit<Notification, 'id' | 'read' | 'createdAt'>): Promise<Notification> {
    const newNotif: Notification = {
      ...notification,
      id: generateId('n'),
      read: false,
      createdAt: new Date().toISOString(),
    };
    save([newNotif, ...getNotifications()]);
    return newNotif;
  },

  /** Delivers the same business event to every active user holding one of the roles. */
  async pushForRoles(
    roles: UserRole[],
    notification: Omit<Notification, 'id' | 'read' | 'createdAt' | 'userId'>,
  ): Promise<Notification[]> {
    const recipients = usersMockService.peekAll()
      .filter(u => u.status === 'active' && roles.includes(u.role))
      .map(u => u.id);
    return Promise.all(recipients.map(userId =>
      notificationsMockService.push({ ...notification, userId })
    ));
  },

  // ── Messagerie du portail client ──────────────────────────
  async listThreads(clientId: string, viewerId: string): Promise<PortalThreadDetail[]> {
    await sleep(320);
    await ensurePortalThreads(clientId);
    const threads = getThreads()
      .filter(t => t.clientId === clientId)
      .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
    const messages = getMessages();
    return threads.map(thread => {
      const list = messages
        .filter(m => m.threadId === thread.id)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      return {
        thread,
        messages: list,
        unreadCount: list.filter(m => !m.readBy.includes(viewerId)).length,
      };
    });
  },

  async createThread(input: {
    clientId: string; subject: string; body: string;
    projectId?: string; projectName?: string; category?: PortalThread['category'];
    authorId: string; authorName: string; authorJobTitle?: string;
  }): Promise<PortalThreadDetail> {
    await sleep(420);
    if (!input.subject.trim()) throw new Error('L\'objet du message est obligatoire.');
    if (!input.body.trim()) throw new Error('Le message est vide.');
    await ensurePortalThreads(input.clientId);
    const thread: PortalThread = {
      id: generateId('thr'),
      clientId: input.clientId,
      subject: input.subject.trim(),
      projectId: input.projectId,
      projectName: input.projectName,
      category: input.category ?? 'question',
      createdAt: new Date().toISOString(),
      lastActivityAt: new Date().toISOString(),
      closed: false,
    };
    const message: PortalMessage = {
      id: generateId('pmg'),
      threadId: thread.id,
      clientId: input.clientId,
      projectId: input.projectId,
      authorRole: 'client',
      authorId: input.authorId,
      authorName: input.authorName,
      authorJobTitle: input.authorJobTitle,
      body: input.body.trim(),
      createdAt: new Date().toISOString(),
      readBy: [input.authorId],
    };
    saveThreads([thread, ...getThreads()]);
    saveMessages([...getMessages(), message]);
    await notificationsMockService.pushForRoles(['PROJECT_MANAGER', 'DIRECTOR'], {
      title: `Nouveau message client – ${thread.subject}`,
      message: `${input.authorName} : ${message.body.slice(0, 110)}${message.body.length > 110 ? '…' : ''}`,
      category: 'task',
      priority: 'medium',
      link: '/client/messages',
    });
    return { thread, messages: [message], unreadCount: 0 };
  },

  async sendPortalMessage(input: {
    threadId: string; body: string; authorRole: PortalAuthorRole;
    authorId: string; authorName: string; authorJobTitle?: string;
    attachment?: PortalAttachment;
  }): Promise<PortalMessage> {
    await sleep(480);
    if (!input.body.trim()) throw new Error('Le message est vide.');
    const threads = getThreads();
    const thread = threads.find(t => t.id === input.threadId);
    if (!thread) throw new Error('Fil de discussion introuvable.');
    if (thread.closed) throw new Error('Ce fil est clôturé : ouvrez une nouvelle conversation.');

    const message: PortalMessage = {
      id: generateId('pmg'),
      threadId: thread.id,
      clientId: thread.clientId,
      projectId: thread.projectId,
      authorRole: input.authorRole,
      authorId: input.authorId,
      authorName: input.authorName,
      authorJobTitle: input.authorJobTitle,
      body: input.body.trim(),
      createdAt: new Date().toISOString(),
      readBy: [input.authorId],
      attachment: input.attachment,
      attachmentSimulated: input.attachment ? true : undefined,
    };
    saveMessages([...getMessages(), message]);
    saveThreads(threads.map(t => t.id === thread.id ? { ...t, lastActivityAt: message.createdAt } : t));
    const event = {
      title: input.authorRole === 'client'
        ? `Message client – ${thread.subject}`
        : `Réponse direction de projet – ${thread.subject}`,
      message: `${input.authorName} : ${message.body.slice(0, 110)}${message.body.length > 110 ? '…' : ''}`,
      category: 'task' as const,
      priority: input.authorRole === 'client' ? 'medium' as const : 'high' as const,
      link: '/client/messages',
    };
    if (input.authorRole === 'client') {
      await notificationsMockService.pushForRoles(['PROJECT_MANAGER', 'DIRECTOR'], event);
    } else {
      const clientUsers = usersMockService.peekAll().filter(u =>
        u.role === 'CLIENT' && u.status === 'active' && (
          (thread.projectId && u.assignedProjects.includes(thread.projectId)) ||
          u.id === input.authorId
        )
      );
      await Promise.all(clientUsers.map(u => notificationsMockService.push({ ...event, userId: u.id })));
    }
    return message;
  },

  /** Simulated manager acknowledgement so the demo thread stays alive. */
  async scheduleManagerReply(threadId: string, clientMessage: string, notifyUserId?: string): Promise<PortalMessage | null> {
    const threads = getThreads();
    const thread = threads.find(t => t.id === threadId);
    if (!thread) return null;
    const reply: PortalMessage = {
      id: generateId('pmg'),
      threadId,
      clientId: thread.clientId,
      projectId: thread.projectId,
      authorRole: 'manager',
      authorId: 'u3',
      authorName: 'Nadia Bouazizi',
      authorJobTitle: 'Directrice de Projets',
      body: [
        `Votre demande « ${clientMessage.slice(0, 70)}${clientMessage.length > 70 ? '…' : ''} » est transmise au chef de projet de ${thread.projectName ?? 'la direction de projet'}.`,
        'Réponse détaillée sous 24 h ouvrées.',
        'Accusé de réception généré automatiquement par le moteur de démonstration.',
      ].join(' '),
      createdAt: new Date(Date.now() + 1500).toISOString(),
      readBy: ['u3'],
    };
    saveMessages([...getMessages(), reply]);
    saveThreads(threads.map(t => t.id === threadId ? { ...t, lastActivityAt: reply.createdAt } : t));
    const event = {
      title: 'Accusé de réception de la direction de projet',
      message: `Un accusé de réception a été posté dans le fil « ${thread.subject} ».`,
      category: 'task' as const,
      priority: 'medium' as const,
      link: '/client/messages',
    };
    if (notifyUserId) {
      await notificationsMockService.push({ ...event, userId: notifyUserId });
    } else {
      const clientUsers = usersMockService.peekAll().filter(u =>
        u.role === 'CLIENT' && u.status === 'active' && (
          (thread.projectId && u.assignedProjects.includes(thread.projectId)) ||
          u.id === reply.authorId
        )
      );
      await Promise.all(clientUsers.map(u => notificationsMockService.push({ ...event, userId: u.id })));
    }
    return reply;
  },

  async markThreadRead(threadId: string, viewerId: string): Promise<void> {
    await sleep(200);
    saveMessages(getMessages().map(m =>
      m.threadId === threadId && !m.readBy.includes(viewerId) ? { ...m, readBy: [...m.readBy, viewerId] } : m
    ));
  },

  async closeThread(threadId: string): Promise<PortalThread | null> {
    await sleep(300);
    const threads = getThreads();
    const idx = threads.findIndex(t => t.id === threadId);
    if (idx === -1) return null;
    threads[idx] = { ...threads[idx], closed: true, lastActivityAt: new Date().toISOString() };
    saveThreads(threads);
    return threads[idx];
  },

  messageCsv(messages: PortalMessage[]): string {
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    return [
      ['Date', 'Auteur', 'Role', 'Fonction', 'Message', 'Piece jointe (simulee)'].map(esc).join(','),
      ...messages.map(m => [
        new Date(m.createdAt).toLocaleString('fr-FR'),
        m.authorName,
        m.authorRole === 'client' ? 'Client' : 'Direction de projet',
        m.authorJobTitle ?? '',
        m.body,
        m.attachment?.name ?? '',
      ].map(esc).join(',')),
    ].join('\n');
  },

  resetToDefaults(): void { storageSet(KEY, MOCK_NOTIFICATIONS); },

  resetPortalMessaging(): void {
    saveMessages([]);
    saveThreads([]);
  },
};
