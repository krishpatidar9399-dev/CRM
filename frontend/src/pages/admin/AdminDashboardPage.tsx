import { Users, UserCheck, Database, Inbox, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DemoBanner } from '@/components/DemoBanner';
import { DEMO_PRODUCT_GROUPS, DEMO_USERS } from '@/data/demoData';

export function AdminDashboardPage() {
  const totalUsers = DEMO_USERS.length;
  const activeUsers = DEMO_USERS.filter((u) => u.isActive).length;

  const totalLeads = DEMO_PRODUCT_GROUPS.reduce((sum, pg) => sum + pg.totalLeads, 0);
  const availableLeads = DEMO_PRODUCT_GROUPS.reduce((sum, pg) => sum + pg.availableLeads, 0);
  const assignedLeads = totalLeads - availableLeads;

  const b2bGroups = DEMO_PRODUCT_GROUPS.filter((pg) => pg.mainGroup === 'B2B');
  const b2cGroups = DEMO_PRODUCT_GROUPS.filter((pg) => pg.mainGroup === 'B2C');

  const b2bUsersCount = DEMO_USERS.filter((u) => u.mainGroup === 'B2B').length;
  const b2cUsersCount = DEMO_USERS.filter((u) => u.mainGroup === 'B2C').length;

  const summaryCards = [
    { label: 'Total Users', value: totalUsers, icon: Users },
    { label: 'Active Users', value: activeUsers, icon: UserCheck },
    { label: 'Total Leads', value: totalLeads.toLocaleString(), icon: Database },
    { label: 'Available Leads', value: availableLeads.toLocaleString(), icon: Inbox },
    { label: 'Assigned Leads', value: assignedLeads.toLocaleString(), icon: CheckCircle2 },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Dashboard</h1>
        <p className="text-sm text-slate-500">
          Overview of users, lead inventory, and B2B / B2C group activity.
        </p>
      </div>

      <DemoBanner />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-8">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {item.label}
                </CardTitle>
                <Icon className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-slate-900">{item.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {[
          { title: 'B2B Overview', badge: 'B2B', usersCount: b2bUsersCount, groups: b2bGroups },
          { title: 'B2C Overview', badge: 'B2C', usersCount: b2cUsersCount, groups: b2cGroups },
        ].map((section) => {
          const groupTotal = section.groups.reduce((s, g) => s + g.totalLeads, 0);
          const groupAvail = section.groups.reduce((s, g) => s + g.availableLeads, 0);
          return (
            <Card key={section.badge}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>{section.title}</CardTitle>
                  <p className="mt-1 text-xs text-slate-500">
                    {section.usersCount} users · {section.groups.length} product groups
                  </p>
                </div>
                <Badge variant="secondary">{section.badge}</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-center">
                  <div>
                    <p className="text-xs text-slate-500">Total Leads</p>
                    <p className="text-base font-semibold text-slate-900">
                      {groupTotal.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Available</p>
                    <p className="text-base font-semibold text-emerald-700">
                      {groupAvail.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Assigned</p>
                    <p className="text-base font-semibold text-slate-700">
                      {(groupTotal - groupAvail).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {section.groups.map((pg) => (
                    <div
                      key={pg.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"
                    >
                      <span className="font-medium text-slate-800">{pg.name}</span>
                      <span className="text-xs text-slate-500">
                        {pg.availableLeads.toLocaleString()} / {pg.totalLeads.toLocaleString()} available
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
