// ============================================================
// SmartSite AI – Reports service facade
// ============================================================
// Demo mode keeps the existing live mock aggregations and portal artefacts.
// API mode reads `/reports/*`; unsupported mock-only series are empty and
// localStorage artefacts are never read or written.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { reportsApiService } from '@/services/api/reports.api-service';
import { reportsMockService } from '@/services/mock/reports.mock-service';

export {
  REPORT_METRICS,
  REPORT_METRIC_LABELS,
  type PortalDocument,
  type PortalDocumentKind,
  type ClientProgressReport,
  type ReportGroupBy,
  type ReportMetric,
  type ReportRow,
  type PeriodPoint,
  type SavedReport,
  type IncidentCategoryPoint,
  type ReportDataset,
  type ReportKpis,
} from '@/services/mock/reports.mock-service';

type DatasetParams = Parameters<typeof reportsMockService.getReportDataset>[0];
type SaveReportPayload = Parameters<typeof reportsMockService.saveReport>[0];

export const reportsService = {
  getDashboardStats: () =>
    isApiMode() ? reportsApiService.getDashboardStats() : reportsMockService.getDashboardStats(),
  getMonthlyProgressData: () =>
    isApiMode()
      ? reportsApiService.getMonthlyProgressData()
      : reportsMockService.getMonthlyProgressData(),
  getMonthlyCostData: () =>
    isApiMode() ? reportsApiService.getMonthlyCostData() : reportsMockService.getMonthlyCostData(),
  getProjectStatusDistribution: (projectIds?: string[]) =>
    isApiMode()
      ? reportsApiService.getProjectStatusDistribution(projectIds)
      : reportsMockService.getProjectStatusDistribution(projectIds),
  getIncidentTrend: () =>
    isApiMode() ? reportsApiService.getIncidentTrend() : reportsMockService.getIncidentTrend(),
  getMaterialConsumptionByProject: () =>
    isApiMode()
      ? reportsApiService.getMaterialConsumptionByProject()
      : reportsMockService.getMaterialConsumptionByProject(),
  getProcurementByMonth: () =>
    isApiMode() ? reportsApiService.getProcurementByMonth() : reportsMockService.getProcurementByMonth(),
  getReportDataset: (params: DatasetParams) =>
    isApiMode() ? reportsApiService.getReportDataset(params) : reportsMockService.getReportDataset(params),
  getIncidentsByCategorySeries: (from: string, to: string) =>
    isApiMode()
      ? reportsApiService.getIncidentsByCategorySeries(from, to)
      : reportsMockService.getIncidentsByCategorySeries(from, to),
  getProcurementSeries: (from: string, to: string) =>
    isApiMode()
      ? reportsApiService.getProcurementSeries(from, to)
      : reportsMockService.getProcurementSeries(from, to),
  listClientReports: (clientId: string) =>
    isApiMode()
      ? Promise.resolve([] as Awaited<ReturnType<typeof reportsMockService.listClientReports>>)
      : reportsMockService.listClientReports(clientId),
  registerReportDownload: (reportId: string) =>
    isApiMode()
      ? Promise.resolve(null as Awaited<ReturnType<typeof reportsMockService.registerReportDownload>>)
      : reportsMockService.registerReportDownload(reportId),
  reportCsv: (reportId: string) =>
    isApiMode() ? Promise.resolve('') : reportsMockService.reportCsv(reportId),
  listPortalDocuments: (clientId: string) =>
    isApiMode()
      ? Promise.resolve([] as Awaited<ReturnType<typeof reportsMockService.listPortalDocuments>>)
      : reportsMockService.listPortalDocuments(clientId),
  documentCsv: (docs: Parameters<typeof reportsMockService.documentCsv>[0]) =>
    reportsMockService.documentCsv(docs),
  listSavedReports: () =>
    isApiMode()
      ? Promise.resolve([] as Awaited<ReturnType<typeof reportsMockService.listSavedReports>>)
      : reportsMockService.listSavedReports(),
  saveReport: (payload: SaveReportPayload) =>
    isApiMode()
      ? Promise.reject(new Error('Les rapports enregistrés ne sont pas disponibles en mode API.'))
      : reportsMockService.saveReport(payload),
  deleteSavedReport: (id: string) =>
    isApiMode() ? undefined : reportsMockService.deleteSavedReport(id),
  toCsv: (
    rows: Parameters<typeof reportsMockService.toCsv>[0],
    metrics: Parameters<typeof reportsMockService.toCsv>[1],
    groupLabel: string,
  ) => reportsMockService.toCsv(rows, metrics, groupLabel),
  datasetJson: (
    dataset: Parameters<typeof reportsMockService.datasetJson>[0],
    meta: Record<string, string>,
  ) => reportsMockService.datasetJson(dataset, meta),
  resetPortalArtefacts: () =>
    isApiMode() ? undefined : reportsMockService.resetPortalArtefacts(),
};
