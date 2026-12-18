export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'OPERARIO' | 'CLIENTE';

export type Environment = 'FROZEN' | 'REFRIGERATED' | 'DRY';

export type SystemModule =
  | 'DASHBOARD'
  | 'APPOINTMENTS'
  | 'RECEIPTS'
  | 'DISPATCHES'
  | 'CROSSDOCK'
  | 'RETURNS'
  | 'STORAGE'
  | 'MAINTENANCE'
  | 'INVENTORY'
  | 'ADJUSTMENTS'
  | 'CUSTOMERS'
  | 'PRODUCTS'
  | 'IMPORT'
  | 'SETTINGS'
  | 'FORKLIFT_TASKS';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  /** Falta en sesiones guardadas antes de que existieran los permisos. */
  modules?: SystemModule[];
  mustChangePassword?: boolean;
  /** Solo CLIENTE: la empresa cuyo inventario consulta. */
  customerId?: string | null;
  customer?: { id: string; name: string } | null;
  passwordResetRequestedAt?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export type CustomerServiceType = 'INVENTORY' | 'CROSS_DOCK' | 'BOTH';
export type MeasureType = 'KG' | 'UND';

export interface Customer {
  id: string;
  code: string;
  name: string;
  taxId?: string | null;
  addressLine?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  serviceType: CustomerServiceType;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { products: number };
}

export interface CustomerOption {
  id: string;
  code: string;
  name: string;
}

export interface Product {
  id: string;
  customerId: string;
  code: string;
  name: string;
  barcode?: string | null;
  measure: MeasureType;
  unit: string;
  environment: Environment;
  shelfLifeDays?: number | null;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  customer?: CustomerOption;
}

// ---------- Recepción de inventario ----------

export type ReceiptStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
export type PalletStatus = 'IN_STORAGE' | 'DISPATCHED';

export interface ProductRef {
  id: string;
  code: string;
  name: string;
  measure: MeasureType;
  unit: string;
  environment: Environment;
}

export type TareKind = 'CANASTILLA' | 'ESTIBA' | 'OTRO';

export interface TareType {
  id: string;
  kind: TareKind;
  name: string;
  weightKg: string;
  isActive: boolean;
}

export interface LineTare {
  id: string;
  tareTypeId: string;
  qty: number;
  tareType: { id: string; kind: TareKind; name: string; weightKg: string };
}

export interface ReceiptLine {
  id: string;
  receiptId: string;
  palletId?: string | null;
  productId: string;
  lotCode: string;
  expiryDate?: string | null;
  grossKg?: string | null;
  canastillas: number;
  estibas: number;
  tareKg?: string | null;
  netKg?: string | null;
  units?: number | null;
  notes?: string | null;
  product: ProductRef;
  tares?: LineTare[];
}

export const TARE_KIND_LABELS: Record<TareKind, string> = {
  CANASTILLA: 'Canastilla',
  ESTIBA: 'Estiba',
  OTRO: 'Otro',
};

export interface Pallet {
  id: string;
  code: string;
  receiptId: string;
  environment: Environment;
  status: PalletStatus;
  lines: ReceiptLine[];
}

export interface Photo {
  id: string;
  key: string;
  url?: string;
  createdAt: string;
}

export interface Receipt {
  id: string;
  code: string;
  customerId: string;
  status: ReceiptStatus;
  receivedAt: string;
  notes?: string | null;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  customer?: CustomerOption;
  pallets: Pallet[];
  photos: Photo[];
  createdAt: string;
  _count?: { pallets: number; lines: number; photos: number };
}

export interface PalletLabel extends Pallet {
  receipt: Receipt & { customer: CustomerOption };
}

// ---------- Cross-dock ----------

export type CrossDockStatus = 'OPEN' | 'CLOSED' | 'CANCELLED';

export interface CrossDockDispatch {
  id: string;
  dispatchedAt: string;
  boxesOut: number;
  destination?: string | null;
  notes?: string | null;
  photos: Photo[];
}

/** Reporte en PDF para el cliente: cantidades recibidas y novedades. */
export interface CrossDockDocument {
  id: string;
  name: string;
  url: string;
  uploadedBy: string;
  createdAt: string;
}

export interface CrossDockReceipt {
  id: string;
  code: string;
  customerId: string;
  status: CrossDockStatus;
  arrivedAt: string;
  boxesIn: number;
  grossKg?: string | null;
  notes?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  boxesOut: number;
  boxesPending: number;
  customer?: CustomerOption;
  dispatches: CrossDockDispatch[];
  photos: Photo[];
  documents?: CrossDockDocument[];
  _count?: { photos: number; documents?: number };
}

// ---------- Sedes ----------

export interface CustomerSite {
  id: string;
  customerId: string;
  name: string;
  addressLine?: string | null;
  city?: string | null;
  contactName?: string | null;
  phone?: string | null;
  notes?: string | null;
  isActive: boolean;
}

// ---------- Salidas (SM) ----------

export type DispatchStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';

export interface LotRef {
  id: string;
  code: string;
  expiryDate?: string | null;
}

export interface DispatchLine {
  id: string;
  dispatchId: string;
  productId: string;
  lotId: string;
  qty: string;
  notes?: string | null;
  product: ProductRef;
  lot: LotRef;
}

export interface Dispatch {
  id: string;
  code: string;
  customerId: string;
  siteId?: string | null;
  status: DispatchStatus;
  dispatchedAt: string;
  notes?: string | null;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  customer?: CustomerOption;
  site?: CustomerSite | null;
  lines: DispatchLine[];
  photos: Photo[];
  _count?: { lines: number; photos: number };
}

// ---------- Ajustes (AJ) ----------

export type AdjustmentDirection = 'IN' | 'OUT';

export interface Adjustment {
  id: string;
  code: string;
  direction: AdjustmentDirection;
  qty: string;
  reason: string;
  notes?: string | null;
  createdAt: string;
  product: ProductRef & { customer?: CustomerOption };
  lot: LotRef;
}

// ---------- Inventario ----------

export interface LotAvailability {
  lotId: string;
  lotCode: string;
  expiryDate?: string | null;
  available: number;
}

export interface StockRow {
  product: Product;
  total: number;
  lots: LotAvailability[];
}

// ---------- Almacenaje ----------

export type StorageChargeUnit = 'POSITION_DAY' | 'KG_DAY';
export type StorageExtraKind = 'CARGUE_DESCARGUE' | 'NIVELACION' | 'OTRO';

export interface StorageRate {
  id: string;
  customerId: string;
  environment: Environment;
  unit: StorageChargeUnit;
  ratePerDay: string;
  validFrom: string;
}

export interface StorageExtraRate {
  id: string;
  customerId: string;
  kind: StorageExtraKind;
  name?: string | null;
  ratePerKg: string;
  validFrom: string;
}

export interface StorageDayRecord {
  id: string;
  date: string;
  customerId: string;
  environment: Environment;
  posIn: number;
  posOut: number;
  kgIn: string;
  kgOut: string;
  kgHandledOverride?: string | null;
  kgLeveled: string;
  note?: string | null;
  invoiceRef?: string | null;
}

export interface StorageDayRow {
  customerId: string;
  customer: CustomerOption;
  environment: Environment;
  record: StorageDayRecord | null;
  posBalance: number;
  kgBalance: number;
  unit: StorageChargeUnit | null;
  rate: number | null;
  storageValue: number;
  kgHandled: number;
  handlingRate: number | null;
  handlingValue: number;
  levelingRate: number | null;
  levelingValue: number;
  totalValue: number;
}

export interface OccupancyCell {
  occupied: number;
  capacity: number;
  available: number;
  pct: number | null;
}

export interface OccupancyDay {
  date: string;
  FROZEN: OccupancyCell;
  REFRIGERATED: OccupancyCell;
  DRY: OccupancyCell;
}

export interface StorageTotals {
  storage: number;
  handling: number;
  leveling: number;
  total: number;
}

export interface MonthlyReport {
  customer: CustomerOption;
  month: string;
  days: { date: string; rows: StorageDayRow[] }[];
  totals: StorageTotals;
  closed: boolean;
  invoiceRefs: string[];
}

export interface BillingSummary {
  month: string;
  closed: boolean;
  rows: { customer: CustomerOption; totals: StorageTotals; invoiceRefs: string[] }[];
  grand: StorageTotals;
}

export interface MonthClosure {
  id: string;
  month: string;
  closedAt: string;
}

// ---------- Mantenimientos CEDI ----------

export type AssetCategory =
  | 'MONTACARGAS'
  | 'ESTIBADOR'
  | 'CUARTO_FRIO'
  | 'BASCULA'
  | 'MUELLE'
  | 'PUERTA_MUELLE'
  | 'ESTANTERIA'
  | 'INFRAESTRUCTURA'
  | 'OTRO';

export type MaintenanceType = 'PREVENTIVE' | 'CORRECTIVE';
export type MaintenanceStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface AssetRef {
  id: string;
  code: string;
  name: string;
  category: AssetCategory;
  location?: string | null;
  horometer?: string | null;
}

export interface Asset extends AssetRef {
  brand?: string | null;
  model?: string | null;
  serial?: string | null;
  notes?: string | null;
  isActive: boolean;
  _count?: { maintenances: number };
  nextMaintenance?: { id: string; code: string; scheduledDate?: string | null; type: MaintenanceType } | null;
  totalSpent?: number;
  maintenances?: Maintenance[];
}

export interface MaintenancePart {
  id: string;
  name: string;
  quantity: string;
  unitPrice: string;
}

export interface Maintenance {
  id: string;
  code: string;
  assetId: string;
  type: MaintenanceType;
  status: MaintenanceStatus;
  scheduledDate?: string | null;
  completedDate?: string | null;
  atHours?: string | null;
  nextServiceDate?: string | null;
  nextServiceHours?: string | null;
  description: string;
  providerName?: string | null;
  laborCost: string;
  notes?: string | null;
  asset?: AssetRef;
  parts: MaintenancePart[];
  photos: Photo[];
  totalCost: number;
  createdAt: string;
  _count?: { photos: number };
}

export interface MaintenanceAlerts {
  overdue: Maintenance[];
  upcoming: Maintenance[];
}

// ---------- Chequeo preoperativo ----------

export type CheckItemResult = 'OK' | 'FAIL' | 'NA';
export type CheckStatus = 'APTO' | 'NO_APTO';

export interface PreOpTemplateItem {
  key: string;
  group: string;
  label: string;
}

export interface PreOpCheckItem {
  id: string;
  key: string;
  group: string;
  label: string;
  result: CheckItemResult;
  observation?: string | null;
  order: number;
}

export interface PreOpCheck {
  id: string;
  code: string;
  assetId: string;
  checkedAt: string;
  status: CheckStatus;
  horometer?: string | null;
  batteryPct?: number | null;
  errorCodes?: string | null;
  notes?: string | null;
  operatorName: string;
  maintenanceId?: string | null;
  asset?: AssetRef;
  items: PreOpCheckItem[];
  photos: Photo[];
  failCount?: number;
}

// ---------- Citas de muelle ----------

export type DockType = 'DOCK_HIGH' | 'PISO';
export type AppointmentPurpose = 'RECIBO' | 'DESPACHO';
export type AppointmentStatus = 'PROGRAMADA' | 'EN_MUELLE' | 'COMPLETADA' | 'NO_SHOW' | 'CANCELADA';

export interface Dock {
  id: string;
  number: number;
  name: string;
  type: DockType;
  isEnabled: boolean;
  restriction?: string | null;
  notes?: string | null;
}

export interface DockAppointment {
  id: string;
  code: string;
  dockId: string;
  purpose: AppointmentPurpose;
  status: AppointmentStatus;
  startAt: string;
  endAt: string;
  partyName: string;
  customerId?: string | null;
  vehiclePlate?: string | null;
  driverName?: string | null;
  contactPhone?: string | null;
  expected?: string | null;
  notes?: string | null;
  arrivedAt?: string | null;
  departedAt?: string | null;
  dock?: Dock;
  customer?: CustomerOption | null;
}

export interface DayAgenda {
  date: string;
  startHour: number;
  endHour: number;
  docks: Dock[];
  appointments: DockAppointment[];
}

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  PROGRAMADA: 'Programada',
  EN_MUELLE: 'En muelle',
  COMPLETADA: 'Completada',
  NO_SHOW: 'No show',
  CANCELADA: 'Cancelada',
};

export const APPOINTMENT_PURPOSE_LABELS: Record<AppointmentPurpose, string> = {
  RECIBO: 'Recibo',
  DESPACHO: 'Despacho',
};

export const DOCK_TYPE_LABELS: Record<DockType, string> = {
  DOCK_HIGH: 'Dock high',
  PISO: 'A piso',
};

// ---------- Devoluciones (DV) ----------

export type ReturnType = 'TOTAL' | 'PARCIAL' | 'POSTERIOR' | 'OTRO';
export type ReturnReason =
  | 'AVERIA'
  | 'SOBRANTE'
  | 'NO_PEDIDO'
  | 'ERROR_DESPACHO'
  | 'TEMPERATURA'
  | 'VENCIMIENTO'
  | 'CALIDAD'
  | 'FUERA_HORARIO'
  | 'DOCUMENTOS'
  | 'OTRO';
export type ReturnStatus =
  | 'EN_BODEGA'
  | 'DESTRUCCION_AUTORIZADA'
  | 'DESTRUIDA'
  | 'DEVUELTA_CLIENTE'
  | 'REINTEGRADA'
  | 'ANULADA'
  | 'LISTO_REDESPACHO'
  | 'REDESPACHADO';

export interface ReturnEvent {
  id: string;
  fromStatus?: ReturnStatus | null;
  toStatus: ReturnStatus;
  personName?: string | null;
  reference?: string | null;
  note?: string | null;
  byName: string;
  createdAt: string;
}

export interface ReturnSummary {
  id: string;
  code: string;
  customerId: string;
  siteId?: string | null;
  type: ReturnType;
  reason: ReturnReason;
  status: ReturnStatus;
  receivedAt: string;
  environment: Environment;
  product: string;
  lotCode?: string | null;
  documentRef?: string | null;
  boxes: number;
  units: number;
  productTempC?: string | null;
  vehicleTempC?: string | null;
  deliveredBy: string;
  receivedBy: string;
  vehiclePlate?: string | null;
  notes?: string | null;
  customer: CustomerOption;
  site?: { id: string; name: string; city?: string | null } | null;
  /** Días de mora con que llegó (solo las reportadas en Sandor). */
  daysLate?: number;
  _count?: { photos: number };
}

export interface ReturnRecord extends ReturnSummary {
  events: ReturnEvent[];
  photos: Photo[];
}

/** Guía que el cliente rechazó o recibió parcial en Sandor y viene de vuelta. */
export interface ExpectedReturn {
  id: string;
  status: 'PENDIENTE' | 'RECIBIDA' | 'DESCARTADA' | 'CANCELADA';
  guide: string;
  partial: boolean;
  customerId?: string | null;
  customer?: CustomerOption | null;
  customerName: string;
  pointName: string;
  environment?: Environment | null;
  guideUnits: number;
  reason: ReturnReason;
  reasonText: string;
  vehiclePlate?: string | null;
  driverName?: string | null;
  occurredAt: string;
  /** Días de mora: debía volver el mismo día en que se reportó. */
  daysLate?: number;
  photoUrl?: string | null;
}

export const RETURN_TYPE_LABELS: Record<ReturnType, string> = {
  TOTAL: 'Total (todo el pedido)',
  PARCIAL: 'Parcial (parte del pedido)',
  POSTERIOR: 'Posterior a la entrega',
  OTRO: 'Otro',
};

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  AVERIA: 'Avería',
  SOBRANTE: 'Sobrante',
  NO_PEDIDO: 'No pedido',
  ERROR_DESPACHO: 'Error de despacho',
  TEMPERATURA: 'Fuera de temperatura',
  VENCIMIENTO: 'Vencido o corta vida',
  CALIDAD: 'Calidad',
  FUERA_HORARIO: 'Fuera de horario',
  DOCUMENTOS: 'Factura u orden de compra',
  OTRO: 'Otro',
};

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  EN_BODEGA: 'En bodega, por definir',
  DESTRUCCION_AUTORIZADA: 'Destrucción autorizada',
  DESTRUIDA: 'Destruida',
  DEVUELTA_CLIENTE: 'Devuelta al cliente',
  REINTEGRADA: 'Reintegrada al inventario',
  ANULADA: 'Anulada',
  LISTO_REDESPACHO: 'Listo para redespacho',
  REDESPACHADO: 'Redespachado',
};

// ---------- Tablero operativo ----------

export interface DashboardTotals {
  ordersPicked: number;
  partiesReceived: number;
  unloadAvgMinutes: number | null;
  unloadCount: number;
  unloadExcluded: number;
  arrivals: number;
  punctualPct: number | null;
  noShows: number;
  netKgReceived: number;
  crossDockBoxesIn: number;
  crossDockBoxesOut: number;
  returns: number;
}

export interface DashboardDay extends Omit<DashboardTotals, 'punctualPct'> {
  date: string;
}

export interface DashboardOverview {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  punctualMinutes: number;
  totals: DashboardTotals;
  previous: DashboardTotals;
  days: DashboardDay[];
  returnsByReason: { reason: ReturnReason; count: number }[];
}

export interface DashboardNow {
  date: string;
  occupancy: OccupancyDay;
  appointments: { scheduled: number; atDock: number; completed: number; noShow: number };
  crossDock: { open: number; boxesPending: number; withoutReport?: number };
  returns: { open: number; olderThan7Days: number; expected?: number; late?: number; toRedispatch?: number };
  maintenanceOverdue: number;
  forkliftTasks?: { pending: number; urgent: number; inProgress: number };
  routines?: { dueToday: number; overdue: number };
  forklifts: { id: string; name: string; check: { id: string; status: CheckStatus } | null }[];
  expiry: { expired: number; soon: number };
}

export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  MONTACARGAS: 'Montacargas',
  ESTIBADOR: 'Estibador',
  CUARTO_FRIO: 'Cuarto frío',
  BASCULA: 'Báscula',
  MUELLE: 'Muelle',
  PUERTA_MUELLE: 'Puerta de muelle',
  ESTANTERIA: 'Estantería',
  INFRAESTRUCTURA: 'Infraestructura',
  OTRO: 'Otro',
};

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  PREVENTIVE: 'Preventivo',
  CORRECTIVE: 'Correctivo',
};

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  SCHEDULED: 'Programado',
  IN_PROGRESS: 'En ejecución',
  COMPLETED: 'Completado',
  CANCELLED: 'Anulado',
};

export const EXTRA_KIND_LABELS: Record<StorageExtraKind, string> = {
  CARGUE_DESCARGUE: 'Cargue / descargue',
  NIVELACION: 'Nivelación de temperatura',
  OTRO: 'Otro',
};

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, string> = {
  DRAFT: 'En registro',
  CONFIRMED: 'Confirmada',
  CANCELLED: 'Anulada',
};

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  DRAFT: 'En registro',
  CONFIRMED: 'Confirmada',
  CANCELLED: 'Anulada',
};

export const CROSSDOCK_STATUS_LABELS: Record<CrossDockStatus, string> = {
  OPEN: 'Abierto',
  CLOSED: 'Cerrado',
  CANCELLED: 'Cancelado',
};

export const SERVICE_TYPE_LABELS: Record<CustomerServiceType, string> = {
  INVENTORY: 'Inventario',
  CROSS_DOCK: 'Cross-dock',
  BOTH: 'Inventario + Cross-dock',
};

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  SUPERVISOR: 'Supervisor',
  OPERARIO: 'Operario',
  CLIENTE: 'Cliente (solo consulta)',
};

// ---------- Tareas de montacargas ----------

export type ForkliftTaskType = 'MOVER_POSICION' | 'BAJAR_A_PISO' | 'SUBIR_A_POSICION';
export type ForkliftTaskStatus = 'PENDIENTE' | 'EN_CURSO' | 'TERMINADA' | 'CANCELADA';

export interface ForkliftTask {
  id: string;
  code: string;
  type: ForkliftTaskType;
  status: ForkliftTaskStatus;
  urgent: boolean;
  environment: Environment;
  fromLocation: string;
  toLocation: string;
  pallets: number;
  palletCode?: string | null;
  customerId?: string | null;
  customer?: CustomerOption | null;
  description?: string | null;
  notes?: string | null;
  assignedToId: string;
  assignedTo: { id: string; fullName: string };
  assetId?: string | null;
  asset?: { id: string; code: string; name: string } | null;
  createdBy: string;
  createdAt: string;
  startedAt?: string | null;
  startedBy?: string | null;
  finishedAt?: string | null;
  finishedBy?: string | null;
  finishNote?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
}

export const FORKLIFT_TASK_TYPE_LABELS: Record<ForkliftTaskType, string> = {
  BAJAR_A_PISO: 'Bajar a piso',
  SUBIR_A_POSICION: 'Subir a posición',
  MOVER_POSICION: 'Mover de posición',
};

export const FORKLIFT_TASK_STATUS_LABELS: Record<ForkliftTaskStatus, string> = {
  PENDIENTE: 'Pendiente',
  EN_CURSO: 'En curso',
  TERMINADA: 'Terminada',
  CANCELADA: 'Cancelada',
};

export const ENVIRONMENT_LABELS: Record<Environment, string> = {
  FROZEN: 'Congelado',
  REFRIGERATED: 'Refrigerado',
  DRY: 'Seco',
};

// ---------- Cronograma de aseo y preventivos ----------

export type RoutineKind = 'ASEO' | 'PREVENTIVO';
export type RoutineFrequency = 'DIARIA' | 'SEMANAL' | 'MENSUAL';
export type RoutineTaskStatus = 'PENDIENTE' | 'HECHA' | 'NO_REALIZADA';

export interface RoutinePlan {
  id: string;
  code: string;
  kind: RoutineKind;
  name: string;
  area: string;
  assetId: string | null;
  asset: { id: string; code: string; name: string; category: AssetCategory } | null;
  instructions: string | null;
  frequency: RoutineFrequency;
  every: number;
  weekdays: number[];
  startDate: string;
  responsibleId: string;
  responsible: { id: string; fullName: string };
  team: string[];
  isActive: boolean;
  nextDate?: string | null;
  overdue?: number;
  createdBy: string;
}

export interface RoutineTask {
  id: string;
  planId: string;
  dueDate: string;
  status: RoutineTaskStatus;
  responsibleId: string;
  responsible: { id: string; fullName: string };
  team: string[];
  doneAt: string | null;
  doneBy: string | null;
  notes: string | null;
  providerName: string | null;
  cost: number | null;
  skippedAt: string | null;
  skippedBy: string | null;
  skipReason: string | null;
  plan: Pick<RoutinePlan, 'id' | 'code' | 'kind' | 'name' | 'area' | 'instructions' | 'asset'>;
  _count: { photos: number };
  photos?: Photo[];
}

export interface RoutineSummary {
  dueToday: number;
  overdue: number;
  mine: number;
}

export const ROUTINE_KIND_LABELS: Record<RoutineKind, string> = {
  ASEO: 'Aseo',
  PREVENTIVO: 'Preventivo',
};

export const ROUTINE_TASK_STATUS_LABELS: Record<RoutineTaskStatus, string> = {
  PENDIENTE: 'Pendiente',
  HECHA: 'Hecha',
  NO_REALIZADA: 'No se hizo',
};

// ---------- Portal de clientes ----------

export interface PortalStockRow {
  product: { id: string; code: string; name: string; environment: Environment; unit: string };
  total: number;
  lots: { lotCode: string; expiryDate: string | null; available: number }[];
}
