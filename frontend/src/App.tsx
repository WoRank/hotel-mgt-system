import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoginPage } from "./features/auth/LoginPage";
import { RoomsPage } from "./features/rooms/RoomsPage";
import { GuestsPage } from "./features/guests/GuestsPage";
import { ReservationsPage } from "./features/reservations/ReservationsPage";
import { NewReservationPage } from "./features/reservations/NewReservationPage";
import { MenuPage } from "./features/pos/MenuPage";
import { PosPage } from "./features/pos/PosPage";
import { InventoryPage } from "./features/inventory/InventoryPage";
import { ProcurementPage } from "./features/procurement/ProcurementPage";
import { StoresPage } from "./features/stores/StoresPage";
import { HousekeepingPage } from "./features/housekeeping/HousekeepingPage";
import { ShiftsPage } from "./features/pos/ShiftsPage";
import { BarPage } from "./features/bar/BarPage";
import { BarItemsPage } from "./features/bar/BarItemsPage";
import { AccountingPage } from "./features/accounting/AccountingPage";
import { ReportsPage } from "./features/reports/ReportsPage";
import { UsersPage } from "./features/users/UsersPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";


const PROPERTY_ID = "00000000-0000-0000-0000-000000000001";
const OUTLET_ID = "c027931b-3899-4b4f-ad4e-408fe6399720";
const STORE_ID = "82703ba3-2966-4fb5-8905-6cb7eff02422";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/reservations" replace />} />
        <Route path="/rooms" element={<RoomsPage propertyId={PROPERTY_ID} />} />
        <Route path="/guests" element={<GuestsPage propertyId={PROPERTY_ID} />} />
        <Route path="/reservations" element={<ReservationsPage />} />
        <Route
          path="/reservations/new"
          element={<NewReservationPage propertyId={PROPERTY_ID} />}
        />
        <Route
          path="/housekeeping"
          element={<HousekeepingPage propertyId={PROPERTY_ID} />}
        />
        <Route path="/stores" element={<StoresPage propertyId={PROPERTY_ID} />} />
        <Route
          path="/pos"
          element={<PosPage outletId={OUTLET_ID} storeId={STORE_ID} />}
        />
        <Route
          path="/pos/menu"
          element={<MenuPage outletId={OUTLET_ID} propertyId={PROPERTY_ID} />}
        />
        <Route
          path="/inventory"
          element={<InventoryPage propertyId={PROPERTY_ID} />}
        />
        <Route
          path="/procurement"
          element={<ProcurementPage propertyId={PROPERTY_ID} storeId={STORE_ID} />}
        />
        <Route
            path="/bar/items"
            element={<BarItemsPage propertyId={PROPERTY_ID} />}
          />

          <Route path="/accounting" element={<AccountingPage propertyId={PROPERTY_ID} />} />
          <Route
            path="/reports"
            element={
              <ReportsPage
                propertyId={PROPERTY_ID}
                outletId={OUTLET_ID}
                storeId={STORE_ID}
              />
            }
            />
        <Route
          path="/bar"
          element={<BarPage storeId={STORE_ID} propertyId={PROPERTY_ID} />}
            />

          <Route path="/" element={<DashboardPage propertyId={PROPERTY_ID} />} />
          <Route path="/users" element={<UsersPage />} />
        <Route path="/shifts" element={<ShiftsPage outletId={OUTLET_ID} />} />

      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}