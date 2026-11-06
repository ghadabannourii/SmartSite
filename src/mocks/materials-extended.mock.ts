// ============================================================
// SmartSite AI – Extended Materials Mock Data
// Richer dataset for the enhanced Materials module
// ============================================================
import type { Material } from '@/types';

/** Extended list used specifically by the enhanced Materials module */
export const MOCK_MATERIALS_EXTENDED: Material[] = [
  {
    id: 'm1', code: 'CIM-001', name: 'Ciment Portland CEM I 42.5',
    description: 'Ciment Portland ordinaire haute résistance initiale',
    category: 'concrete', unit: 'bag', unitPrice: 14.5,
    currentStock: 120, reservedStock: 40, minimumStock: 10, maximumStock: 100,
    supplierId: 'sup1', warehouseId: 'wh2',
    specifications: 'NF EN 197-1, CEM I 42,5 N',
    createdAt: '2024-01-10T08:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'm2', code: 'SAB-001', name: 'Sable Fin 0/4',
    description: 'Sable de carrière lavé granulométrie 0 à 4 mm',
    category: 'concrete', unit: 'm3', unitPrice: 45,
    currentStock: 50, reservedStock: 20, minimumStock: 20, maximumStock: 300,
    supplierId: 'sup7', warehouseId: 'wh2',
    specifications: 'Propreté > 80%, équivalent de sable ES > 75',
    createdAt: '2024-01-10T08:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'm3', code: 'GRA-001', name: 'Gravier 15/25',
    description: 'Gravier concassé calcaire granulométrie 15/25',
    category: 'concrete', unit: 'm3', unitPrice: 55,
    currentStock: 30, reservedStock: 10, minimumStock: 30, maximumStock: 200,
    supplierId: 'sup7', warehouseId: 'wh1',
    specifications: 'Los Angeles < 30, Micro-Deval < 20',
    createdAt: '2024-01-10T08:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'm4', code: 'FER-012', name: 'Fer à Béton 12mm',
    description: 'Barres acier HA Fe500D Ø12mm en barres de 12m',
    category: 'steel', unit: 'ton', unitPrice: 1850,
    currentStock: 20, reservedStock: 8, minimumStock: 20, maximumStock: 80,
    supplierId: 'sup2', warehouseId: 'wh1',
    specifications: 'NF EN 10080, Re=500 MPa min',
    createdAt: '2024-02-01T08:00:00Z', updatedAt: '2026-11-02T10:00:00Z',
  },
  {
    id: 'm5', code: 'BRI-001', name: 'Briques Creuses 20x20x40',
    description: 'Parpaing creux béton 20x20x40 cm, résistance 5 MPa',
    category: 'concrete', unit: 'unit', unitPrice: 1.8,
    currentStock: 5000, reservedStock: 2000, minimumStock: 500, maximumStock: 20000,
    supplierId: 'sup7', warehouseId: 'wh5',
    specifications: 'NF EN 771-3, classe de résistance 5',
    createdAt: '2024-02-01T08:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'm6', code: 'PEI-001', name: 'Peinture Blanche Façade',
    description: 'Peinture acrylique façade blanc cassé résistance intempéries',
    category: 'finishing', unit: 'liter', unitPrice: 12,
    currentStock: 10, reservedStock: 0, minimumStock: 50, maximumStock: 500,
    supplierId: 'sup6', warehouseId: 'wh1',
    specifications: 'EN 1062, classe W3, A0',
    createdAt: '2024-05-01T08:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 'm7', code: 'CIM-002', name: 'Iron (Acier HA Ø16)',
    description: 'Barres acier haute adhérence Fe500D diamètre 16mm',
    category: 'steel', unit: 'm3', unitPrice: 1900,
    currentStock: 121, reservedStock: 50, minimumStock: 8, maximumStock: 80,
    supplierId: 'sup2', warehouseId: 'wh1',
    specifications: 'NF EN 10080, Re=500 MPa min',
    createdAt: '2024-02-01T08:00:00Z', updatedAt: '2026-11-02T10:00:00Z',
  },
  {
    id: 'm8', code: 'CIM-010', name: 'GRAVEL (Gravier 8/16)',
    description: 'Gravier concassé de calcaire granulométrie 8/16',
    category: 'concrete', unit: 'm2', unitPrice: 55,
    currentStock: 0, reservedStock: 0, minimumStock: 30, maximumStock: 200,
    supplierId: 'sup7', warehouseId: 'wh1',
    specifications: 'Los Angeles < 30, Micro-Deval < 20',
    createdAt: '2024-01-10T08:00:00Z', updatedAt: '2026-11-03T10:00:00Z',
  },
];

// ── Extended flow log entries ───────────────────────────────
export interface FlowLogEntry {
  id: string;
  materialId: string;
  type: 'IN' | 'OUT' | 'ANOMALY';
  quantity: number;
  previousStock: number;
  newStock: number;
  projectId?: string;
  userId: string;
  reason: string;
  reference?: string;
  anomalyType?: 'overstock' | 'negative' | 'unusual_rate';
  date: string;
}

export const MOCK_FLOW_LOG: FlowLogEntry[] = [
  { id: 'fl1', materialId: 'm5', type: 'OUT', quantity: -10, previousStock: 5010, newStock: 5000, projectId: 'p5', userId: 'u4', reason: 'Consommation chantier – Bâtiment B niveau 1', reference: 'CONS-P5-046', date: '2026-11-02T07:30:00Z' },
  { id: 'fl2', materialId: 'm1', type: 'IN', quantity: 50, previousStock: 70, newStock: 120, userId: 'u5', reason: 'Réception BC-2026-041', reference: 'BC-2026-041', date: '2026-10-15T10:30:00Z' },
  { id: 'fl3', materialId: 'm3', type: 'OUT', quantity: -5, previousStock: 35, newStock: 30, projectId: 'p1', userId: 'u4', reason: 'Consommation béton fondations', date: '2026-10-28T08:00:00Z' },
  { id: 'fl4', materialId: 'm6', type: 'OUT', quantity: -15, previousStock: 25, newStock: 10, projectId: 'p3', userId: 'u4', reason: 'Finition façade Aile Est', date: '2026-10-30T10:00:00Z' },
  { id: 'fl5', materialId: 'm4', type: 'OUT', quantity: -3, previousStock: 23, newStock: 20, projectId: 'p1', userId: 'u4', reason: 'Armatures niveau 7', date: '2026-11-01T07:30:00Z' },
  { id: 'fl6', materialId: 'm2', type: 'OUT', quantity: -20, previousStock: 70, newStock: 50, projectId: 'p1', userId: 'u9', reason: 'Dosage béton fondations', date: '2026-10-25T09:00:00Z' },
  { id: 'fl7', materialId: 'm8', type: 'ANOMALY', quantity: -30, previousStock: 30, newStock: 0, projectId: 'p2', userId: 'u4', reason: 'Consommation accélérée non planifiée', anomalyType: 'unusual_rate', date: '2026-11-03T13:00:00Z' },
  { id: 'fl8', materialId: 'm1', type: 'OUT', quantity: -10, previousStock: 130, newStock: 120, projectId: 'p2', userId: 'u9', reason: 'Coulage dalle niveau 3', date: '2026-11-04T08:00:00Z' },
];

// ── ML training history (simulated consumption data) ────────
export interface MLDataPoint {
  date: string;
  consumption: number;
  stock: number;
  weather: string;
  predictedConsumption?: number;
}

export const MOCK_ML_HISTORY: Record<string, MLDataPoint[]> = {
  'm6': [ // Peinture Blanche – low stock scenario
    { date: '2026-10-25', consumption: 2.5, stock: 25, weather: 'sunny' },
    { date: '2026-10-26', consumption: 3.1, stock: 22.5, weather: 'sunny' },
    { date: '2026-10-27', consumption: 1.8, stock: 19.4, weather: 'cloudy' },
    { date: '2026-10-28', consumption: 3.5, stock: 17.6, weather: 'sunny' },
    { date: '2026-10-29', consumption: 2.9, stock: 14.1, weather: 'sunny' },
    { date: '2026-10-30', consumption: 2.4, stock: 11.7, weather: 'cloudy' },
    { date: '2026-10-31', consumption: 0.8, stock: 9.3, weather: 'rain' },
    { date: '2026-11-01', consumption: 0.0, stock: 9.3, weather: 'rain' },
    { date: '2026-11-02', consumption: 3.2, stock: 9.3, weather: 'sunny' },
    { date: '2026-11-03', consumption: 2.8, stock: 6.1, weather: 'sunny' },
    { date: '2026-11-04', consumption: 3.4, stock: 3.3, weather: 'cloudy' },
    { date: '2026-11-05', consumption: 3.1, stock: 0.2, weather: 'sunny' },
    { date: '2026-11-06', consumption: 2.7, stock: 10, weather: 'sunny', predictedConsumption: 2.8 },
  ],
  'm3': [
    { date: '2026-10-25', consumption: 1.2, stock: 48, weather: 'sunny' },
    { date: '2026-10-26', consumption: 2.1, stock: 46.8, weather: 'sunny' },
    { date: '2026-10-27', consumption: 0.8, stock: 44.7, weather: 'cloudy' },
    { date: '2026-10-28', consumption: 1.5, stock: 43.9, weather: 'sunny' },
    { date: '2026-10-29', consumption: 1.9, stock: 42.4, weather: 'sunny' },
    { date: '2026-10-30', consumption: 1.3, stock: 40.5, weather: 'cloudy' },
    { date: '2026-10-31', consumption: 0.4, stock: 39.2, weather: 'rain' },
    { date: '2026-11-01', consumption: 1.1, stock: 39.2, weather: 'cloudy' },
    { date: '2026-11-02', consumption: 1.8, stock: 38.1, weather: 'sunny' },
    { date: '2026-11-03', consumption: 2.2, stock: 36.3, weather: 'sunny' },
    { date: '2026-11-04', consumption: 1.7, stock: 34.1, weather: 'cloudy' },
    { date: '2026-11-05', consumption: 1.9, stock: 32.4, weather: 'sunny' },
  ],
};

// ── Smart Score data ────────────────────────────────────────
export interface SmartScoreData {
  materialId: string;
  score: number; // 0-100
  efficiency: number;
  wasteRate: number;
  stockRotation: number;
  supplierScore: number;
  trend: 'up' | 'down' | 'stable';
  recommendation: string;
}

export const MOCK_SMART_SCORES: SmartScoreData[] = [
  { materialId: 'm1', score: 78, efficiency: 85, wasteRate: 3.2, stockRotation: 4.1, supplierScore: 88, trend: 'up', recommendation: 'Optimal. Continuer le rythme de commande actuel.' },
  { materialId: 'm2', score: 62, efficiency: 70, wasteRate: 8.1, stockRotation: 2.8, supplierScore: 80, trend: 'down', recommendation: 'Taux de gaspillage élevé. Réviser les dosages.' },
  { materialId: 'm3', score: 45, efficiency: 55, wasteRate: 12.3, stockRotation: 1.5, supplierScore: 75, trend: 'down', recommendation: 'Rupture de stock imminente. Commander immédiatement.' },
  { materialId: 'm4', score: 71, efficiency: 78, wasteRate: 2.8, stockRotation: 3.2, supplierScore: 82, trend: 'stable', recommendation: 'Bon niveau. Surveiller la consommation niveau 8+.' },
  { materialId: 'm5', score: 82, efficiency: 88, wasteRate: 2.1, stockRotation: 5.4, supplierScore: 79, trend: 'up', recommendation: 'Excellent. Score leader du chantier.' },
  { materialId: 'm6', score: 18, efficiency: 25, wasteRate: 15.8, stockRotation: 0.3, supplierScore: 70, trend: 'down', recommendation: 'CRITIQUE. Stock épuisé dans < 24h. Commander en urgence.' },
  { materialId: 'm7', score: 88, efficiency: 90, wasteRate: 1.8, stockRotation: 6.1, supplierScore: 90, trend: 'up', recommendation: 'Excellent rendement. Maintenir.' },
  { materialId: 'm8', score: 5, efficiency: 10, wasteRate: 20.0, stockRotation: 0.0, supplierScore: 79, trend: 'down', recommendation: 'RUPTURE. Aucun stock disponible. Commande urgente requise.' },
];
