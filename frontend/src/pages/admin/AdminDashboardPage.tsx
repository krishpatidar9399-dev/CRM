import { useEffect, useState } from 'react';
import { Users, UserCheck, Database, Inbox, CheckCircle2, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const API_URL = import.meta.env.VITE_API_URL || '/api';

interface DashboardGroup {
  id: string;
  name: string;
  mainGroup: 'B2B' | 'B2C';
  totalLeads: number;
  availableLeads: number;
}

interface DashboardSection {
  mainGroup: 'B2B' | 'B2C';
  usersCount: number;
  productGroups: DashboardGroup[];
}

interface AdminDashboardData {
  totalUsers: number;
  activeUsers: number;
  totalLeads: number;
  availableLeads: number;
  assignedLeads: number;
  sections: DashboardSection[];
}

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/admin/dashboard`, { credentials: 'include' })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.dashboard) throw new Error(body?.message || 'Could not load dashboard data.');
        return body.dashboard as AdminDashboardData;
      })
      .then((dashboard) => { if (active) setData(dashboard); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Could not load dashboard data.'); })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, []);

  const summaryCards = [
    { label: 'Total Users', value: data?.totalUsers ?? 0, icon: Users },
    { label: 'Active Users', value: data?.activeUsers ?? 0, icon: UserCheck },
    { label: 'Total Leads', value: data?.totalLeads ?? 0, icon: Database },
    { label: 'Available Leads', value: data?.availableLeads ?? 0, icon: Inbox },
    { label: 'Assigned Leads', value: data?.assignedLeads ?? 0, icon: CheckCircle2 },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Dashboard</h1>
        <p className="text-sm text-slate-500">Live overview of users, lead inventory, and B2B / B2C activity.</p>
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-8">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-slate-500 uppercase tracking-wider">{item.label}</CardTitle>
                <Icon className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-slate-900">{loading ? '—' : item.value.toLocaleString()}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {(data?.sections ?? []).map((section) => {
          const groupTotal = section.productGroups.reduce((sum, group) => sum + group.totalLeads, 0);
          const groupAvailable = section.productGroups.reduce((sum, group) => sum + group.availableLeads, 0);
          return (
            <Card key={section.mainGroup}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>{section.mainGroup} Overview</CardTitle>
                  <p className="mt-1 text-xs text-slate-500">
                    {section.usersCount} users · {section.productGroups.length} product groups
                  </p>
                </div>
                <Badge variant="secondary">{section.mainGroup}</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-center">
                  <div>
                    <p className="text-xs text-slate-500">Total Leads</p>
                    <p className="text-base font-semibold text-slate-900">{loading ? '—' : groupTotal.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Available</p>
                    <p className="text-base font-semibold text-emerald-700">{loading ? '—' : groupAvailable.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Assigned</p>
                    <p className="text-base font-semibold text-slate-700">
                      {loading ? '—' : (groupTotal - groupAvailable).toLocaleString()}
                    </p>
                  </div>
                </div>

                {section.productGroups.length > 0 ? (
                  <div className="space-y-2">
                    {section.productGroups.map((group) => (
                      <div key={group.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                        <span className="font-medium text-slate-800">{group.name}</span>
                        <span className="text-xs text-slate-500">
                          {group.availableLeads.toLocaleString()} / {group.totalLeads.toLocaleString()} available
                        </span>
                      </div>
                    ))}
                  </div>
                ) : !loading && <p className="text-sm text-slate-500">No product groups configured.</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
