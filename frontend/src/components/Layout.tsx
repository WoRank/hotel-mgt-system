import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { currentUser, tokenStore } from "../lib/auth";
import { can } from "../lib/permissions";

export function Layout() {
  const nav = useNavigate();
  const user = currentUser() as {
    id: string;
    role: string;
    full_name?: string;
    email?: string;
  } | null;
  const role = user?.role;
  const [menuOpen, setMenuOpen] = useState(false);

  function logout() {
    tokenStore.clear();
    nav("/login");
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-brand-50 text-brand-700"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  const links = [
    { to: "/reservations", label: "Reservations", show: true },
    { to: "/rooms", label: "Rooms", show: true },
    { to: "/guests", label: "Guests", show: true },
    { to: "/housekeeping", label: "Housekeeping", show: can(role, "housekeeping", "read") },
    { to: "/pos", label: "POS", show: can(role, "pos", "sale") },
    { to: "/pos/menu", label: "Menu", show: can(role, "pos", "sale") },
    { to: "/shifts", label: "Shifts", show: can(role, "pos", "sale") },
    { to: "/inventory", label: "Inventory", show: can(role, "inventory", "read") },
    { to: "/bar", label: "Bar", show: can(role, "inventory", "read") },
    { to: "/bar/items", label: "Bar items", show: can(role, "inventory", "manage") },
    { to: "/procurement", label: "Procurement", show: can(role, "procurement", "manage") },
    { to: "/stores", label: "Stores", show: can(role, "property", "manage") },
  ].filter((l) => l.show);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              H
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">HMS</span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex flex-1 items-center gap-1">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={linkClass}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop user block */}
          <div className="hidden lg:flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium text-slate-900">
                {user?.full_name ?? user?.email ?? "User"}
              </div>
              <div className="text-xs capitalize text-slate-500">
                {role?.replace(/_/g, " ")}
              </div>
            </div>
            <button
              onClick={logout}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="ml-auto lg:hidden inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Toggle menu"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {menuOpen ? (
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              ) : (
                <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile nav drawer */}
        {menuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3">
            <nav className="flex flex-col gap-1">
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} className={linkClass}
                  onClick={() => setMenuOpen(false)}>
                  {l.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <div className="mb-2 px-2">
                <div className="text-sm font-medium text-slate-900">
                  {user?.full_name ?? user?.email ?? "User"}
                </div>
                <div className="text-xs capitalize text-slate-500">
                  {role?.replace(/_/g, " ")}
                </div>
              </div>
              <button
                onClick={logout}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                Sign out
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
        <Outlet />
      </main>
    </div>
  );
}