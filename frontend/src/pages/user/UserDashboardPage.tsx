import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Gauge, Layers, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface UserDashboardData {
  userName: string;
  mainGroup: string;
  leadsFetchedToday: number;
  dailyLimit: number;
  totalAssigned: number;
  unreadCount: number;
  pendingCount: number;
  currentBatch: {
    id: string;
    productGroupName: string;
    total: number;
    completed: number;
    pending: number;
  } | null;
}

export function UserDashboardPage() {
  const [data, setData] = useState<UserDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/user/dashboard`, { credentials: 'include' })
      .then((res) => res.json())
      .then((json) => {
        if (json.ok) setData(json.dashboard);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading dashboard...</div>;
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome, {data?.userName ?? 'User'}
          </h1>
          <p className="text-sm text-slate-500">
            Track your daily lead quota, unread leads, and current batch progress.
          </p>
        </div>
        <Badge variant="secondary" className="w-fit text-xs px-3 py-1">
          Main Group: {data?.mainGroup ?? '—'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Assigned Main Group
            </CardTitle>
            <Layers className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{data?.mainGroup ?? '—'}</div>
            <p className="mt-1 text-xs text-slate-500">
              {data?.unreadCount ?? 0} unread of {data?.totalAssigned ?? 0} assigned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Leads Fetched Today
            </CardTitle>
            <CalendarCheck className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              {data?.leadsFetchedToday ?? 0}{' '}
              <span className="text-sm font-normal text-slate-400">
                / {data?.dailyLimit ?? 100}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Daily limit</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Current Batch Progress
            </CardTitle>
            <Gauge className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent>
            {data?.currentBatch ? (
              <>
                <div className="text-2xl font-bold text-slate-900">
                  {data.currentBatch.completed} / {data.currentBatch.total}
                </div>
                <p className="mt-1 text-xs text-amber-600 font-medium">
                  {data.currentBatch.pending} Pending in {data.currentBatch.productGroupName}
                </p>
              </>
            ) : (
              <div className="text-sm text-slate-500">No active batch yet</div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>
            View your unread leads or fetch a new batch from your permitted product groups.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link to="/user/my-leads">
            <Button>
              Open My Leads
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/user/add-leads">
            <Button variant="outline">Go to Add Leads</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
