import { Link, Outlet, useNavigate } from "react-router-dom";
import { currentUser, tokenStore } from "../lib/auth";
import { can } from "../lib/permissions";

export function Layout() {
  const nav = useNavigate();
  const user = currentUser();

  function logout() {
    tokenStore.clear();
    nav("/login");
  }

  const role = user?.role;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="font-semibold">HMS</span>
          <nav className="flex gap-4 text-sm">
            <Link to="/reservations" className="hover:underline">Reservations</Link>
            <Link to="/rooms" className="hover:underline">Rooms</Link>
            <Link to="/guests" className="hover:underline">Guests</Link>

            {can(role, "housekeeping", "read") && (
              <Link to="/housekeeping" className="hover:underline">Housekeeping</Link>
            )}

            {can(role, "pos", "sale") && (
              <>
                <Link to="/pos" className="hover:underline">POS</Link>
                <Link to="/pos/menu" className="hover:underline">Menu</Link>
              </>
            )}
            {can(role, "inventory", "read") && (
              <Link to="/inventory" className="hover:underline">Inventory</Link>
            )}
            {can(role, "procurement", "manage") && (
              <Link to="/procurement" className="hover:underline">Procurement</Link>
            )}
            {can(role, "property", "manage") && (
              <Link to="/stores" className="hover:underline">Stores</Link>
            )}
          </nav>
        </div>
        <div className="text-sm flex items-center gap-4">
          <span>{user?.role}</span>
          <button onClick={logout} className="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600">
            Logout
          </button>
        </div>
      </header>
      <main className="p-6 max-w-6xl mx-auto">
        <Outlet />
      </main>
    </div>
  );
}