// ============================================================
// SmartSite AI – Demo Data Reset
// Restores every mock collection while keeping the current session
// and UI preferences (language/theme) intact.
// ============================================================
import { storageClear } from './storage.service';
import { usePermissionsStore } from '@/stores/permissions-store';
import { usersMockService } from './users.mock-service';
import { projectsMockService } from './projects.mock-service';
import { employeesMockService } from './employees.mock-service';
import { clientsMockService } from './clients.mock-service';
import { suppliersMockService } from './suppliers.mock-service';
import { materialsMockService } from './materials.mock-service';
import { procurementMockService } from './procurement.mock-service';
import { planningMockService } from './planning.mock-service';
import { incidentsMockService } from './incidents.mock-service';
import { notificationsMockService } from './notifications.mock-service';
import { aiMockService } from './ai.mock-service';
import { auditMockService } from './audit.mock-service';
import { permissionsMockService } from './permissions.mock-service';
import { toolCallingMockService } from './tool-calling.mock-service';
import { settingsMockService } from './settings.mock-service';

/** Keys preserved across a data reset: active demo session + UI preferences only. */
const PRESERVED_KEYS = ['auth', 'auth_session', 'ui'];

export function resetAllDemoData(): void {
  storageClear(PRESERVED_KEYS);
  usersMockService.resetToDefaults();
  projectsMockService.resetToDefaults();
  employeesMockService.resetToDefaults();
  clientsMockService.resetToDefaults();
  suppliersMockService.resetToDefaults();
  materialsMockService.resetToDefaults();
  procurementMockService.resetToDefaults();
  planningMockService.resetToDefaults();
  incidentsMockService.resetToDefaults();
  notificationsMockService.resetToDefaults();
  notificationsMockService.resetPortalMessaging();
  aiMockService.resetToDefaults();
  auditMockService.resetToDefaults();
  permissionsMockService.resetToDefaults();
  toolCallingMockService.resetToDefaults();
  settingsMockService.resetToDefaults();
  usePermissionsStore.getState().reload();
  console.info('[SmartSite AI] Demo data has been reset to initial state.');
}
