import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { LoginPage } from './pages/Login';
import { ForgotPasswordPage } from './pages/ForgotPassword';
import { ResetPasswordPage } from './pages/ResetPassword';
import { AccountPage } from './pages/Account';
import { HomePage } from './pages/Home';
import { CustomersPage } from './pages/Customers';
import { ProductsPage } from './pages/Products';
import { UsersPage } from './pages/Users';
import { ReceiptsPage } from './pages/Receipts';
import { ReceiptDetailPage } from './pages/ReceiptDetail';
import { PalletLabelPage } from './pages/PalletLabel';
import { CrossDockPage } from './pages/CrossDock';
import { CrossDockDetailPage } from './pages/CrossDockDetail';
import { DispatchesPage } from './pages/Dispatches';
import { DispatchDetailPage } from './pages/DispatchDetail';
import { InventoryPage } from './pages/Inventory';
import { AdjustmentsPage } from './pages/Adjustments';
import { SettingsPage } from './pages/Settings';
import { ImportPage } from './pages/Import';
import { StorageDailyPage } from './pages/StorageDaily';
import { StorageOccupancyPage } from './pages/StorageOccupancy';
import { StorageMonthlyPage } from './pages/StorageMonthly';
import { StorageBillingPage } from './pages/StorageBilling';
import { MaintenancesPage } from './pages/Maintenances';
import { MaintenanceDetailPage } from './pages/MaintenanceDetail';
import { MaintenanceSchedulePage } from './pages/MaintenanceSchedule';
import { AssetsPage } from './pages/Assets';
import { PreOpChecksPage } from './pages/PreOpChecks';
import { PreOpCheckNewPage } from './pages/PreOpCheckNew';
import { PreOpCheckDetailPage } from './pages/PreOpCheckDetail';
import { AppointmentsPage } from './pages/Appointments';
import { ReturnsPage } from './pages/Returns';
import { ReturnNewPage } from './pages/ReturnNew';
import { ReturnDetailPage } from './pages/ReturnDetail';
import { StorageRatesPage } from './pages/StorageRates';
import { MorePage } from './pages/More';
import { ForkliftTasksPage } from './pages/ForkliftTasks';
import { ProtectedLayout } from './components/ProtectedLayout';
import { useAuthStore } from './lib/auth-store';
import { useCan } from './lib/modules';
import type { SystemModule } from './lib/types';

function PublicOnly({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.accessToken);
  if (token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AdminOnly({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (user?.role !== 'ADMIN') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function ModuleOnly({ module }: { module: SystemModule }) {
  const can = useCan();
  return can(module) ? <Outlet /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <LoginPage />
          </PublicOnly>
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route element={<ModuleOnly module="RECEIPTS" />}>
          <Route path="/receipts" element={<ReceiptsPage />} />
          <Route path="/receipts/:id" element={<ReceiptDetailPage />} />
          <Route path="/pallets/:palletId/label" element={<PalletLabelPage />} />
        </Route>
        <Route element={<ModuleOnly module="CROSSDOCK" />}>
          <Route path="/crossdock" element={<CrossDockPage />} />
          <Route path="/crossdock/:id" element={<CrossDockDetailPage />} />
        </Route>
        <Route element={<ModuleOnly module="DISPATCHES" />}>
          <Route path="/dispatches" element={<DispatchesPage />} />
          <Route path="/dispatches/:id" element={<DispatchDetailPage />} />
        </Route>
        <Route element={<ModuleOnly module="INVENTORY" />}>
          <Route path="/inventory" element={<InventoryPage />} />
        </Route>
        <Route element={<ModuleOnly module="ADJUSTMENTS" />}>
          <Route path="/adjustments" element={<AdjustmentsPage />} />
        </Route>
        <Route element={<ModuleOnly module="STORAGE" />}>
          <Route path="/storage" element={<StorageDailyPage />} />
          <Route path="/storage/occupancy" element={<StorageOccupancyPage />} />
          <Route path="/storage/monthly" element={<StorageMonthlyPage />} />
          <Route path="/storage/billing" element={<StorageBillingPage />} />
          <Route path="/storage/rates" element={<StorageRatesPage />} />
        </Route>
        <Route element={<ModuleOnly module="APPOINTMENTS" />}>
          <Route path="/appointments" element={<AppointmentsPage />} />
        </Route>
        <Route element={<ModuleOnly module="RETURNS" />}>
          <Route path="/returns" element={<ReturnsPage />} />
          <Route path="/returns/new" element={<ReturnNewPage />} />
          <Route path="/returns/:id" element={<ReturnDetailPage />} />
        </Route>
        <Route element={<ModuleOnly module="MAINTENANCE" />}>
          <Route path="/maintenance" element={<MaintenancesPage />} />
          <Route path="/maintenance/schedule" element={<MaintenanceSchedulePage />} />
          <Route path="/maintenance/assets" element={<AssetsPage />} />
          <Route path="/maintenance/checks" element={<PreOpChecksPage />} />
          <Route path="/maintenance/checks/new" element={<PreOpCheckNewPage />} />
          <Route path="/maintenance/checks/:id" element={<PreOpCheckDetailPage />} />
          <Route path="/maintenance/:id" element={<MaintenanceDetailPage />} />
        </Route>
        <Route element={<ModuleOnly module="CUSTOMERS" />}>
          <Route path="/customers" element={<CustomersPage />} />
        </Route>
        <Route element={<ModuleOnly module="PRODUCTS" />}>
          <Route path="/products" element={<ProductsPage />} />
        </Route>
        <Route element={<ModuleOnly module="SETTINGS" />}>
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route element={<ModuleOnly module="IMPORT" />}>
          <Route path="/import" element={<ImportPage />} />
        </Route>
        <Route element={<ModuleOnly module="FORKLIFT_TASKS" />}>
          <Route path="/forklift-tasks" element={<ForkliftTasksPage />} />
        </Route>
        <Route path="/more" element={<MorePage />} />
        <Route
          path="/users"
          element={
            <AdminOnly>
              <UsersPage />
            </AdminOnly>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
