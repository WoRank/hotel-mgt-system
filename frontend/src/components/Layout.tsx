import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BedDouble,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock,
  LayoutDashboard,
  Martini,
  Package,
  ShoppingCart,
  Sparkles,
  Truck,
  UserCog,
  Users,
  UtensilsCrossed,
  Warehouse,
} from "lucide-react";
import { currentUser, tokenStore } from "../lib/auth";
import { can } from "../lib/permissions";

type NavItem = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  show: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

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
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? "bg-brand-50 text-brand-700"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  const groups: NavGroup[] = [
    {
      label: "Front Desk",
      items: [
        { to: "/reservations", label: "Reservations", icon: CalendarDays, show: true },
        { to: "/rooms", label: "Rooms", icon: BedDouble, show: true },
        { to: "/guests", label: "Guests", icon: Users, show: true },
        {
          to: "/housekeeping",
          label: "Housekeeping",
          icon: Sparkles,
          show: can(role, "housekeeping", "read"),
        },
      ],
    },
    {
      label: "Food & Beverage",
      items: [
        { to: "/pos", label: "POS", icon: UtensilsCrossed, show: can(role, "pos", "sale") },
        { to: "/pos/menu", label: "Menu", icon: ClipboardList, show: can(role, "pos", "sale") },
        { to: "/shifts", label: "Shifts", icon: Clock, show: can(role, "pos", "sale") },
      ],
    },
    {
      label: "Inventory",
      items: [
        { to: "/inventory", label: "Inventory", icon: Package, show: can(role, "inventory", "read") },
        { to: "/bar", label: "Bar", icon: Martini, show: can(role, "inventory", "read") },
        {
          to: "/bar/items",
          label: "Bar items",
          icon: ShoppingCart,
          show: can(role, "inventory", "manage"),
        },
        {
          to: "/procurement",
          label: "Procurement",
          icon: Truck,
          show: can(role, "procurement", "manage"),
        },
        { to: "/stores", label: "Stores", icon: Warehouse, show: can(role, "property", "manage") },
        { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },

// Users link — super_admin only
{ to: "/users", label: "Users", icon: UserCog, show: can(role, "user", "manage") },
      ],
    },
    {
      label: "Finance",
      items: [
        { to: "/accounting", label: "Accounting", icon: BookOpen, show: can(role, "audit", "read") },
        { to: "/reports", label: "Reports", icon: BarChart3, show: can(role, "audit", "read") },
      ],
    },
  ];
  

  // filter each group's items, drop empty groups
  const visibleGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.show) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              H
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">HMS</span>
          </Link>

          {/* Desktop grouped nav */}
          <nav className="hidden xl:flex flex-1 items-center gap-6 overflow-x-auto">
            {visibleGroups.map((g) => (
              <div key={g.label} className="flex flex-col gap-0.5">
                <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {g.label}
                </span>
                <div className="flex items-center gap-0.5">
                  {g.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          `flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? "bg-brand-50 text-brand-700"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          }`
                        }
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Desktop user block */}
          <div className="hidden xl:flex items-center gap-3 shrink-0">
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
            className="ml-auto xl:hidden inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100"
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

        {/* Mobile nav drawer — grouped */}
        {menuOpen && (
          <div className="xl:hidden border-t border-slate-200 bg-white px-4 py-3 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="flex flex-col gap-4">
              {visibleGroups.map((g) => (
                <div key={g.label}>
                  <div className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {g.label}
                  </div>
                  <nav className="flex flex-col gap-0.5">
                    {g.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          className={linkClass}
                          onClick={() => setMenuOpen(false)}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </nav>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-slate-100 pt-3">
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

      <main className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6 sm:py-6">
        <Outlet />
      </main>
    </div>
  );
}