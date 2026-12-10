import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  ClipboardList,
  LogOut,
  Menu,
  X,
  UserCircle2,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const userNavItems = [
  { to: '/user', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/user/add-leads', label: 'Add Leads', icon: PlusCircle },
  { to: '/user/my-leads', label: 'My Leads', icon: ClipboardList },
];

export function UserLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout, impersonation, refreshUser } = useAuth();
  const [returningToAdmin, setReturningToAdmin] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  async function returnToAdmin() {
    setReturningToAdmin(true);
    setReturnError(null);
    try {
      const res = await fetch(`${API_URL}/auth/stop-impersonation`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not return to Admin.');
      await refreshUser();
      navigate('/admin/hr', { replace: true });
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Could not return to Admin.');
    } finally {
      setReturningToAdmin(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-slate-50">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <UserCircle2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 leading-tight">CRM Workspace</p>
              <p className="text-[11px] text-slate-500">User Panel</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {userNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="text-sm font-medium text-slate-500">
            {user?.name ?? 'User Panel'}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">Main Group: {user?.mainGroup ?? '—'}</Badge>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {impersonation && (
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-amber-950">Admin is viewing this account as {user?.name}.</p>
                <p className="text-xs text-amber-800">Actions in this session run as this user and are recorded in the audit log.</p>
                {returnError && <p className="mt-1 text-xs text-red-700">{returnError}</p>}
              </div>
              <Button type="button" onClick={returnToAdmin} disabled={returningToAdmin}>
                <ShieldCheck className="h-4 w-4" />
                {returningToAdmin ? 'Returning...' : 'Return to Admin'}
              </Button>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
