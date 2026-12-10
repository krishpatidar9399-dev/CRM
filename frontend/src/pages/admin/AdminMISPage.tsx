import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Download, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface MISRow {
  id: string;
  name: string;
  email: string;
  mainGroup: 'B2B' | 'B2C' | null;
  isActive: boolean;
  fetchedLeads: number;
  workedLeads: number;
}

interface MISResponse {
  report: MISRow[];
  totals: { users: number; fetchedLeads: number; workedLeads: number };
}

function toLocalDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function csvCell(value: string | number) {
  const safeValue = String(value).replace(/^[=+\-@\t\r]/, (prefix) => `'${prefix}`);
  return `"${safeValue.replace(/"/g, '""')}"`;
}

export function AdminMISPage() {
  const today = toLocalDateInput(new Date());
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [search, setSearch] = useState('');
  const [report, setReport] = useState<MISRow[]>([]);
  const [totals, setTotals] = useState({ users: 0, fetchedLeads: 0, workedLeads: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!from || !to || from > to) {
      setError('Start date must be on or before end date.');
      setReport([]);
      setTotals({ users: 0, fetchedLeads: 0, workedLeads: 0 });
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    async function loadReport() {
      setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({ from, to });
        const res = await fetch(`${API_URL}/admin/reports/mis?${query}`, {
          credentials: 'include',
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Could not load MIS report.');
        const result = data as MISResponse;
        setReport(result.report ?? []);
        setTotals(result.totals ?? { users: 0, fetchedLeads: 0, workedLeads: 0 });
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Could not reach the backend server.');
        setReport([]);
        setTotals({ users: 0, fetchedLeads: 0, workedLeads: 0 });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadReport();
    return () => controller.abort();
  }, [from, to]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return report;
    return report.filter((row) => row.name.toLowerCase().includes(query) || row.email.toLowerCase().includes(query));
  }, [report, search]);

  function chooseDay(day: Date) {
    const value = toLocalDateInput(day);
    setFrom(value);
    setTo(value);
  }

  function downloadCsv() {
    const header = ['Name', 'Email', 'Main Group', 'Account Status', 'Leads Fetched', 'Leads Worked', 'From Date', 'To Date'];
    const rows = filteredRows.map((row) => [
      row.name,
      row.email,
      row.mainGroup ?? '',
      row.isActive ? 'Active' : 'Inactive',
      row.fetchedLeads,
      row.workedLeads,
      from,
      to,
    ]);
    const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `mis-report-${from}-to-${to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">MIS Report</h1>
        <p className="text-sm text-slate-500">Date-wise lead fetching and work activity by user.</p>
      </div>

      <Card className="mb-6">
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-end">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mis-from">From date</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input id="mis-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="pl-9" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mis-to">To date</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input id="mis-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="pl-9" />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => chooseDay(new Date())}>Today</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                chooseDay(yesterday);
              }}
            >
              Yesterday
            </Button>
            <Button type="button" onClick={downloadCsv} disabled={loading || Boolean(error)}>
              <Download className="h-4 w-4" /> Download CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card><CardContent className="p-5"><p className="text-xs text-slate-500">Users in report</p><p className="mt-1 text-2xl font-bold text-slate-900">{totals.users}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-xs text-slate-500">Leads fetched</p><p className="mt-1 text-2xl font-bold text-slate-900">{totals.fetchedLeads}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-xs text-slate-500">Leads worked</p><p className="mt-1 text-2xl font-bold text-slate-900">{totals.workedLeads}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>User-wise Activity</CardTitle>
            <CardDescription>Worked leads count each assigned lead once when its status was updated during the selected dates.</CardDescription>
          </div>
          <div className="relative w-full sm:max-w-64">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input placeholder="Search user..." value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead>User</TableHead><TableHead>Email</TableHead><TableHead>Main Group</TableHead>
              <TableHead>Status</TableHead><TableHead className="text-right">Fetched</TableHead><TableHead className="text-right">Worked</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">Loading MIS report...</TableCell></TableRow>
              ) : filteredRows.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">No user activity found for these dates.</TableCell></TableRow>
              ) : filteredRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-slate-900">{row.name}</TableCell>
                  <TableCell>{row.email}</TableCell>
                  <TableCell>{row.mainGroup ?? '—'}</TableCell>
                  <TableCell><Badge variant={row.isActive ? 'success' : 'destructive'}>{row.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                  <TableCell className="text-right tabular-nums">{row.fetchedLeads}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.workedLeads}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
