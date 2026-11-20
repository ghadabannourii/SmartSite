import { beforeEach, describe, expect, it } from 'vitest';
import { authMockService, DEMO_PASSWORD } from '@/services/mock/auth.mock-service';
import { notificationsMockService } from '@/services/mock/notifications.mock-service';
import { usersMockService } from '@/services/mock/users.mock-service';
import { storageGet, storageSet } from '@/services/mock/storage.service';
import { resetAllDemoData } from '@/services/mock/reset-demo';

beforeEach(() => {
  localStorage.clear();
});

describe('persistance mock', () => {
  it('rejects values with an unexpected shape instead of crashing consumers', () => {
    storageSet('users', null);
    expect(storageGet('users', ['fallback'], value => Array.isArray(value))).toEqual(['fallback']);
  });
});

describe('authentification de démonstration', () => {
  it('accepts the shared demo password for seeded accounts only', async () => {
    const seeded = await authMockService.login('admin@smartsite.tn', DEMO_PASSWORD);
    expect(seeded.success).toBe(true);
    expect(seeded.user?.role).toBe('SUPER_ADMIN');
    expect(authMockService.getSession()?.user.id).toBe('u1');

    const registered = await authMockService.register({
      firstName: 'Test', lastName: 'Client', email: 'client.test@smartsite.tn',
      password: 'Motdepasse-2026',
    });
    expect(registered.success).toBe(true);
    expect((await authMockService.login('client.test@smartsite.tn', DEMO_PASSWORD)).success).toBe(false);
    expect((await authMockService.login('client.test@smartsite.tn', 'Motdepasse-2026')).success).toBe(true);
  });

  it('never persists a password in clear text', async () => {
    await authMockService.register({
      firstName: 'Plain', lastName: 'Text', email: 'no-plain@smartsite.tn', password: 'Secret-2026',
    });
    const serialized = JSON.stringify(Object.entries(localStorage));
    expect(serialized).not.toContain('Secret-2026');
  });

  it('does not use demo shortcuts to log into a disabled account', async () => {
    await usersMockService.toggleStatus('u4');
    const user = await authMockService.loginAsRole('SITE_MANAGER');
    expect(user?.id).not.toBe('u4');
    expect(user?.status).toBe('active');
  });
});

describe('notifications', () => {
  it('never leaks notifications to another user', async () => {
    await notificationsMockService.push({
      title: 'Privée', message: 'Pour u1', category: 'system', priority: 'medium', userId: 'u1',
    });
    expect((await notificationsMockService.list('u1')).map(n => n.title)).toContain('Privée');
    expect((await notificationsMockService.list('u2')).map(n => n.title)).not.toContain('Privée');
    const unreadBefore = await notificationsMockService.getUnreadCount('u1');
    await notificationsMockService.markAllAsRead('u2');
    expect(await notificationsMockService.getUnreadCount('u1')).toBe(unreadBefore);
  });
});

describe('réset de démonstration', () => {
  it('restores collections while preserving session and UI preferences', async () => {
    storageSet('auth', { state: { isAuthenticated: true }, version: 0 });
    storageSet('ui', { state: { language: 'en' }, version: 0 });
    await notificationsMockService.push({
      title: 'Temporaire', message: '', category: 'system', priority: 'low', userId: 'u1',
    });
    resetAllDemoData();
    expect(storageGet('auth', null)).not.toBeNull();
    expect(storageGet('ui', null)).not.toBeNull();
    expect(localStorage.getItem('smartsite_credentials')).toBeNull();
    expect((await notificationsMockService.list('u1')).some(n => n.title === 'Temporaire')).toBe(false);
  });
});

describe('protection du Super Administrateur', () => {
  it('refuses to disable the last active SUPER_ADMIN', async () => {
    const admins = usersMockService.peekAll().filter(u => u.role === 'SUPER_ADMIN' && u.status === 'active');
    expect(admins.length).toBeGreaterThan(0);
    for (const admin of admins.slice(0, -1)) await usersMockService.toggleStatus(admin.id);
    await expect(usersMockService.toggleStatus(admins[admins.length - 1].id)).rejects.toThrow(/dernier Super Administrateur/);
  });
});
