import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { permissionsApiService } from './permissions.api-service';

const BASE = 'https://api.example.test/api/v1';

function ok(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, message: 'ok', data, meta: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', BASE);
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('API permissions adapter', () => {
  it('maps the serialized role matrix without demo or unknown permissions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok([
      {
        id: '65f0c3a2b9d4e8f1a2b3c4d5',
        code: 'PROJECT_MANAGER',
        permissions: ['projects.read', 'not-a-permission', 'tasks.read'],
        updatedAt: '2026-11-25T10:00:00.000Z',
        updatedBy: '65f0c3a2b9d4e8f1a2b3c4d6',
      },
    ])));

    const matrix = await permissionsApiService.getMatrix();

    expect(matrix).toEqual([{
      role: 'PROJECT_MANAGER',
      permissions: ['projects.read', 'tasks.read'],
      updatedAt: '2026-11-25T10:00:00.000Z',
      updatedBy: '65f0c3a2b9d4e8f1a2b3c4d6',
    }]);
    expect(fetchMockUrl()).toBe(`${BASE}/permissions/matrix`);
  });

  it('maps overrides to the frontend shape', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok([{
      userId: '65f0c3a2b9d4e8f1a2b3c4d5',
      granted: ['reports.export'],
      revoked: ['users.delete'],
      updatedAt: '2026-11-25T10:00:00.000Z',
      updatedBy: '65f0c3a2b9d4e8f1a2b3c4d6',
    }])));

    await expect(permissionsApiService.getOverrides()).resolves.toEqual([{
      userId: '65f0c3a2b9d4e8f1a2b3c4d5',
      granted: ['reports.export'],
      revoked: ['users.delete'],
      updatedAt: '2026-11-25T10:00:00.000Z',
      updatedBy: '65f0c3a2b9d4e8f1a2b3c4d6',
    }]);
  });

  it('uses the real role and override mutation routes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(null));
    vi.stubGlobal('fetch', fetchMock);

    await permissionsApiService.setRolePermissions('DIRECTOR', ['projects.read', 'projects.read']);
    await permissionsApiService.toggleRolePermission('DIRECTOR', 'projects.read', true);
    await permissionsApiService.setGroupPermissions('DIRECTOR', ['projects.read'], false);
    await permissionsApiService.setOverride('65f0c3a2b9d4e8f1a2b3c4d5', ['reports.export'], []);
    await permissionsApiService.clearOverride('65f0c3a2b9d4e8f1a2b3c4d5');

    const calls = fetchMock.mock.calls;
    expect(calls.map(([url]) => url)).toEqual([
      `${BASE}/roles/DIRECTOR/permissions`,
      `${BASE}/roles/DIRECTOR/permissions/toggle`,
      `${BASE}/roles/DIRECTOR/permissions/group`,
      `${BASE}/permissions/overrides/65f0c3a2b9d4e8f1a2b3c4d5`,
      `${BASE}/permissions/overrides/65f0c3a2b9d4e8f1a2b3c4d5`,
    ]);
    expect(calls.map(([, options]) => options.method)).toEqual(['PUT', 'POST', 'POST', 'PUT', 'DELETE']);
    expect(JSON.parse(String(calls[0]?.[1]?.body))).toEqual({ permissions: ['projects.read'] });
    expect(JSON.parse(String(calls[3]?.[1]?.body))).toEqual({ granted: ['reports.export'], revoked: [] });
  });

  it('fails explicitly because the backend has no reset route', async () => {
    await expect(permissionsApiService.resetToDefaults()).rejects.toThrow('indisponible');
  });
});

function fetchMockUrl(): string {
  const fetchMock = vi.mocked(globalThis.fetch);
  return String(fetchMock.mock.calls[0]?.[0] ?? '');
}
