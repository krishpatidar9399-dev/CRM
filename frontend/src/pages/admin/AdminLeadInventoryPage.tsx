import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Trash2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog } from '@/components/ui/dialog';
import { LEAD_STATUSES } from '@/types/crm';
import type { LeadStatus, MainGroup } from '@/types/crm';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const STATUS_TO_ENUM: Record<LeadStatus, string> = {
  Pending: 'PENDING',
  'Call Not Received': 'CALL_NOT_RECEIVED',
  'Switch Off': 'SWITCH_OFF',
  Busy: 'BUSY',
  Interested: 'INTERESTED',
  'Not Interested': 'NOT_INTERESTED',
  'Wrong Number': 'WRONG_NUMBER',
};

interface ProductSummary {
  id: string;
  name: string;
  mainGroup: MainGroup;
  totalLeads: number;
  availableLeads: number;
  statusCounts: Array<{ status: LeadStatus; count: number }>;
}

interface InventoryLead {
  id: string;
  name: string;
  phone: string;
  email: string;
  mainGroup: MainGroup;
  productGroupId: string;
  productGroupName: string;
  importBatchName: string;
  isAssigned: boolean;
  assignedToName?: string;
  status: LeadStatus | null;
  isRead: boolean;
}

type StatusFilter = 'ALL' | 'UNASSIGNED' | LeadStatus;
type DeleteTarget =
  | { kind: 'single'; lead: InventoryLead }
  | { kind: 'status'; productGroup: ProductSummary; status: StatusFilter; count: number };

export function AdminLeadInventoryPage() {
  const [productGroups, setProductGroups] = useState<ProductSummary[]>([]);
  const [leads, setLeads] = useState<InventoryLead[]>([]);
  const [mainGroupFilter, setMainGroupFilter] = useState<'ALL' | MainGroup>('ALL');
  const [selectedProductGroupId, setSelectedProductGroupId] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [availability, setAvailability] = useState<'ALL' | 'AVAILABLE' | 'ASSIGNED'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const visibleProductGroups = useMemo(
    () => productGroups.filter((pg) => mainGroupFilter === 'ALL' || pg.mainGroup === mainGroupFilter),
    [productGroups, mainGroupFilter]
  );
  const selectedProductGroup = productGroups.find((pg) => pg.id === selectedProductGroupId) ?? null;

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedProductGroupId) params.set('productGroupId', selectedProductGroupId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter === 'UNASSIGNED' ? 'UNASSIGNED' : STATUS_TO_ENUM[statusFilter]);
      if (availability !== 'ALL') params.set('availability', availability);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`${API_URL}/admin/leads?${params.toString()}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not load lead inventory.');
      setProductGroups(data.productGroups ?? []);
      setLeads(data.leads ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach backend server.');
    } finally {
      setLoading(false);
    }
  }, [selectedProductGroupId, statusFilter, availability, search]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory, reloadKey]);

  function chooseProductGroup(id: string) {
    setSelectedProductGroupId((current) => current === id ? '' : id);
    setStatusFilter('ALL');
    setAvailability('ALL');
    setNotice(null);
  }

  function statusCount(group: ProductSummary, status: StatusFilter) {
    if (status === 'UNASSIGNED') return group.availableLeads;
    if (status === 'ALL') return group.totalLeads;
    return group.statusCounts.find((entry) => entry.status === status)?.count ?? 0;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const isBulk = deleteTarget.kind === 'status';
      const res = await fetch(
        isBulk ? `${API_URL}/admin/leads` : `${API_URL}/admin/leads/${deleteTarget.lead.id}`,
        {
          method: 'DELETE',
          credentials: 'include',
          ...(isBulk ? {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productGroupId: deleteTarget.productGroup.id,
              status: deleteTarget.status === 'UNASSIGNED'
                ? 'UNASSIGNED'
                : STATUS_TO_ENUM[deleteTarget.status as LeadStatus],
            }),
          } : {}),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not delete selected leads.');
      setNotice(isBulk ? data.message : 'Lead moved to deleted.');
      setDeleteTarget(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach backend server.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lead Inventory</h1>
          <p className="text-sm text-slate-500">View product lead counts, inspect statuses, and remove leads by status.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)} disabled={loading}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <Card className="mb-6">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Leads by Product</CardTitle>
              <CardDescription>Click a product to see its available and status-wise counts.</CardDescription>
            </div>
            <Select value={mainGroupFilter} onChange={(e) => setMainGroupFilter(e.target.value as 'ALL' | MainGroup)} className="sm:max-w-48">
              <option value="ALL">All Main Groups</option>
              <option value="B2B">B2B</option>
              <option value="B2C">B2C</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {visibleProductGroups.length === 0 && !loading ? (
            <p className="py-6 text-center text-sm text-slate-500">No product groups or leads found. Add products and upload leads first.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProductGroups.map((group) => {
                const selected = selectedProductGroupId === group.id;
                return (
                  <button
                    type="button"
                    key={group.id}
                    onClick={() => chooseProductGroup(group.id)}
                    className={`rounded-xl border p-4 text-left transition-colors ${selected ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-400'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{group.name}</span>
                      <Badge variant="outline">{group.mainGroup}</Badge>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div><span className="text-slate-500">Total leads</span><div className="font-semibold">{group.totalLeads.toLocaleString()}</div></div>
                      <div><span className="text-slate-500">Available</span><div className="font-semibold">{group.availableLeads.toLocaleString()}</div></div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {group.statusCounts.map((item) => (
                        <Badge key={item.status} variant="secondary">{item.status}: {item.count}</Badge>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {selectedProductGroup && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{selectedProductGroup.mainGroup} → {selectedProductGroup.name} status counts</CardTitle>
            <CardDescription>Select a status to view those leads and remove that status group if needed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant={statusFilter === 'UNASSIGNED' ? 'default' : 'outline'} size="sm" onClick={() => setStatusFilter('UNASSIGNED')}>
                Available: {selectedProductGroup.availableLeads}
              </Button>
              {LEAD_STATUSES.map((status) => (
                <Button key={status} variant={statusFilter === status ? 'default' : 'outline'} size="sm" onClick={() => setStatusFilter(status)}>
                  {status}: {statusCount(selectedProductGroup, status)}
                </Button>
              ))}
              <Button variant={statusFilter === 'ALL' ? 'default' : 'outline'} size="sm" onClick={() => setStatusFilter('ALL')}>
                All: {selectedProductGroup.totalLeads}
              </Button>
            </div>
            {statusFilter !== 'ALL' && statusCount(selectedProductGroup, statusFilter) > 0 && (
              <Button variant="destructive" size="sm" onClick={() => setDeleteTarget({
                kind: 'status', productGroup: selectedProductGroup, status: statusFilter,
                count: statusCount(selectedProductGroup, statusFilter),
              })}>
                <Trash2 className="h-4 w-4" /> Delete {statusCount(selectedProductGroup, statusFilter)} {statusFilter === 'UNASSIGNED' ? 'available' : statusFilter} lead(s)
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="space-y-4">
          <div>
            <CardTitle>Leads</CardTitle>
            <CardDescription>{loading ? 'Loading leads...' : `${leads.length} leads shown (up to 500 per view)`}</CardDescription>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input placeholder="Search name, phone, email..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={selectedProductGroupId || 'ALL'} onChange={(e) => {
              setSelectedProductGroupId(e.target.value === 'ALL' ? '' : e.target.value);
              setStatusFilter('ALL');
            }}>
              <option value="ALL">All Product Groups</option>
              {visibleProductGroups.map((group) => <option key={group.id} value={group.id}>{group.mainGroup} → {group.name}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
              <option value="ALL">All statuses</option>
              <option value="UNASSIGNED">Available (Unassigned)</option>
              {LEAD_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </Select>
            <Select value={availability} onChange={(e) => setAvailability(e.target.value as 'ALL' | 'AVAILABLE' | 'ASSIGNED')}>
              <option value="ALL">Available and assigned</option>
              <option value="AVAILABLE">Available</option>
              <option value="ASSIGNED">Assigned</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lead</TableHead><TableHead>Phone</TableHead><TableHead>Product</TableHead>
                <TableHead>Upload Batch</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">Loading leads...</TableCell></TableRow>
              ) : leads.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">No leads match the selected filters.</TableCell></TableRow>
              ) : leads.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell><div className="font-medium text-slate-900">{lead.name}</div><div className="text-xs text-slate-500">{lead.email || '—'}</div></TableCell>
                  <TableCell className="font-mono text-xs">{lead.phone || '—'}</TableCell>
                  <TableCell><Badge variant="outline">{lead.mainGroup} → {lead.productGroupName}</Badge></TableCell>
                  <TableCell className="text-xs text-slate-500">{lead.importBatchName}</TableCell>
                  <TableCell>{lead.status ? <Badge variant={lead.status === 'Pending' ? 'warning' : 'secondary'}>{lead.status}</Badge> : <Badge variant="success">Available</Badge>}{lead.assignedToName && <div className="mt-1 text-xs text-slate-500">{lead.assignedToName}</div>}</TableCell>
                  <TableCell className="text-right"><Button variant="ghost" size="icon" onClick={() => setDeleteTarget({ kind: 'single', lead })} aria-label={`Delete ${lead.name}`}><Trash2 className="h-4 w-4 text-red-600" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => deleting ? undefined : setDeleteTarget(null)}
        title={deleteTarget?.kind === 'status' ? 'Delete Leads by Status' : 'Confirm Lead Deletion'}
        description={deleteTarget?.kind === 'status'
          ? `Move ${deleteTarget.count} ${deleteTarget.status === 'UNASSIGNED' ? 'available' : deleteTarget.status} lead(s) from ${deleteTarget.productGroup.name} to deleted?`
          : deleteTarget?.kind === 'single'
            ? `Move "${deleteTarget.lead.name}" (${deleteTarget.lead.mainGroup} → ${deleteTarget.lead.productGroupName}) to deleted?`
            : undefined}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
          <Button variant="destructive" onClick={() => void confirmDelete()} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
