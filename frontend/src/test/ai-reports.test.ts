import { beforeEach, describe, expect, it } from 'vitest';
import { MOCK_USERS } from '@/mocks/users.mock';
import { aiMockService } from '@/services/mock/ai.mock-service';
import { REPORT_METRICS, reportsMockService } from '@/services/mock/reports.mock-service';
import { resetAllDemoData } from '@/services/mock/reset-demo';
import { storageSet } from '@/services/mock/storage.service';

beforeEach(() => {
  localStorage.clear();
  resetAllDemoData();
  storageSet('auth', { state: { user: MOCK_USERS[0], isAuthenticated: true } });
});

describe('AI simulations stay deterministic and transparent', () => {
  it('routes a stock question through the simulated tool-calling response', async () => {
    const conversation = await aiMockService.createConversation('u1', 'Conversation test');
    const { assistantMsg } = await aiMockService.sendMessage(
      conversation.id,
      'Quels matériaux sont en rupture de stock ?',
      'p1',
    );

    expect(assistantMsg.toolCalls?.[0]?.name).toBe('getLowStockMaterials');
    expect(assistantMsg.toolCalls?.[0]?.result).toMatchObject({ simulated: true });
    expect(assistantMsg.sources?.length).toBeGreaterThan(0);
    expect(assistantMsg.content.length).toBeGreaterThan(0);
  });

  it('scores the local RAG corpus and records the query history', async () => {
    const response = await aiMockService.searchKnowledge({ query: 'casque sécurité', topK: 3, userId: 'u1' });
    expect(response.results.length).toBeGreaterThan(0);
    expect(response.meta.engine).toContain('scoring lexical local');
    expect(response.results.every(result => result.score > 0)).toBe(true);

    const history = await aiMockService.listSearchHistory('u1');
    expect(history[0]?.query).toBe('casque sécurité');

    await expect(aiMockService.searchKnowledge({ query: '   ', userId: 'u1' })).rejects.toThrow(/vide/);
  });

  it('labels computer-vision results as simulated rules, not real inference', async () => {
    const analysis = await aiMockService.analyzeImage({
      imageUrl: 'demo://scene/test',
      imageName: 'test.jpg',
      projectId: 'p1',
      analysisType: 'ppe',
      uploadedById: 'u1',
    });
    expect(analysis.status).toBe('completed');
    expect(analysis.detections.length).toBeGreaterThan(0);
    expect(analysis.notes).toContain('Détections simulées');

    expect(aiMockService.quotaReached()).toBe(false);
    expect(aiMockService.analysisQuota()).toBeGreaterThan(0);
    await aiMockService.deleteAnalysis(analysis.id);
  });
});

describe('reports and CSV exports', () => {
  const range = { from: '2026-01-01', to: '2026-12-31', groupBy: 'project' as const };

  it('aggregates KPIs and applies the project scope to every series', async () => {
    const all = await reportsMockService.getReportDataset(range);
    expect(all.rows.length).toBeGreaterThan(0);
    expect(all.kpis.projectsInScope).toBeGreaterThan(0);
    expect(all.kpis.budget).toBeGreaterThan(0);

    const scoped = await reportsMockService.getReportDataset({ ...range, projectIds: ['p1'] });
    expect(scoped.kpis.projectsInScope).toBe(1);
    expect(scoped.rows.length).toBeLessThanOrEqual(all.rows.length);
  });

  it('produces parsable CSV/JSON exports from the same dataset', async () => {
    const dataset = await reportsMockService.getReportDataset(range);
    const csv = reportsMockService.toCsv(dataset.rows, REPORT_METRICS.slice(0, 2), 'Projet');
    expect(csv.split('\n')[0]).toContain('Regroupement');
    expect(csv.split('\n').length).toBe(dataset.rows.length + 1);

    const json = reportsMockService.datasetJson(dataset, { periode: '2026' });
    const parsed = JSON.parse(json) as { engine: string; kpis: unknown; rows: unknown[] };
    expect(parsed.engine).toContain('démo');
    expect(parsed.kpis).toBeTruthy();
    expect(parsed.rows.length).toBe(dataset.rows.length);
  });
});
