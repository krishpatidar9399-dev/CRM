import { useEffect, useState, useCallback } from 'react';
import { Search, Eye, MailOpen, Mail, RotateCcw, PhoneCall, Copy, Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { LEAD_STATUSES, type LeadStatus } from '@/types/crm';
import { cn } from '@/utils/cn';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function phoneLink(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

interface ProductTab {
  id: string;
  name: string;
  mainGroup: string;
  assignedCount: number;
  unreadCount: number;
}

interface UserLeadItem {
  assignmentId: string;
  leadId: string;
  mainGroup: string;
  productGroupId: string;
  productGroupName: string;
  name: string;
  phone: string;
  email: string;
  state: string;
  source: string;
  customFields: Record<string, string>;
  status: LeadStatus;
  isRead: boolean;
  readAt: string | null;
  assignedAt: string;
}

type MarkedAsFilter = 'unread' | 'read' | 'all';

export function UserMyLeadsPage() {
  // Dynamic product tabs from database
  const [productTabs, setProductTabs] = useState<ProductTab[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('ALL');

  // Filters (default Marked As = 'unread')
  const [markedAs, setMarkedAs] = useState<MarkedAsFilter>('unread');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [assignedFilter, setAssignedFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');

  // Leads & filter metadata from API
  const [leads, setLeads] = useState<UserLeadItem[]>([]);
  const [counts, setCounts] = useState({ all: 0, unread: 0, read: 0 });
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [availableSources, setAvailableSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Active opened lead dialog
  const [activeLead, setActiveLead] = useState<UserLeadItem | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  const loadProductTabs = useCallback(async () => {
    const res = await fetch(`${API_URL}/user/product-groups`, { credentials: 'include' });
    const data = await res.json();
    if (res.ok && data.productGroups) {
      setProductTabs(data.productGroups);
    }
  }, []);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('markedAs', markedAs);
      if (selectedProductId !== 'ALL') params.set('productGroupId', selectedProductId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (stateFilter !== 'ALL') params.set('state', stateFilter);
      if (dateFilter !== 'all') params.set('date', dateFilter);
      if (assignedFilter !== 'all') params.set('assigned', assignedFilter);
      if (sourceFilter !== 'ALL') params.set('source', sourceFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`${API_URL}/user/leads?${params.toString()}`, {
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok) {
        setLeads(data.leads ?? []);
        if (data.counts) setCounts(data.counts);
        if (data.filterOptions) {
          setAvailableStates(data.filterOptions.states ?? []);
          setAvailableSources(data.filterOptions.sources ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [
    markedAs,
    selectedProductId,
    statusFilter,
    stateFilter,
    dateFilter,
    assignedFilter,
    sourceFilter,
    search,
  ]);

  useEffect(() => {
    loadProductTabs();
  }, [loadProductTabs]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  async function handleOpenLead(lead: UserLeadItem) {
    setActiveLead(lead);

    // Automatically mark as Read in database for this user when opened
    if (!lead.isRead) {
      const res = await fetch(`${API_URL}/user/leads/${lead.assignmentId}/read`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (res.ok) {
        setActiveLead((prev) => (prev ? { ...prev, isRead: true } : prev));
        await Promise.all([loadLeads(), loadProductTabs()]);
      }
    }
  }

  async function copyLeadPhone(phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      window.setTimeout(() => setCopiedPhone(null), 1800);
    } catch {
      setCopiedPhone(null);
    }
  }

  async function handleStatusChange(assignmentId: string, nextStatus: LeadStatus) {
    const res = await fetch(`${API_URL}/user/leads/${assignmentId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      if (activeLead?.assignmentId === assignmentId) {
        setActiveLead((prev) => (prev ? { ...prev, status: nextStatus, isRead: true } : prev));
      }
      await Promise.all([loadLeads(), loadProductTabs()]);
    }
  }

  function handleResetFilters() {
    setMarkedAs('unread');
    setStatusFilter('ALL');
    setStateFilter('ALL');
    setDateFilter('all');
    setAssignedFilter('all');
    setSourceFilter('ALL');
    setSearch('');
  }

  const totalUnreadAllProducts = productTabs.reduce((s, t) => s + t.unreadCount, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Leads</h1>
        <p className="text-sm text-slate-500">
          Select a product tab and filter your assigned leads. Opening a lead marks it as Read for your account.
        </p>
      </div>

      {/* 1. Horizontal Product Tabs (Dynamic from Database, Scrollable) */}
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedProductId('ALL')}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-colors',
              selectedProductId === 'ALL'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            )}
          >
            <span>All Products</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                selectedProductId === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-700'
              )}
            >
              {totalUnreadAllProducts}
            </span>
          </button>

          {productTabs.map((tab) => {
            const active = selectedProductId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedProductId(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-colors',
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
              >
                <span>{tab.name}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  )}
                >
                  {tab.unreadCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Lead Filters Bar (Marked As first, followed by Status, State, By Date, Assigned, Lead Source, Product) */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8">
            {/* Marked As (Default: Unread) */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Marked As
              </label>
              <Select
                aria-label="Marked As"
                value={markedAs}
                onChange={(e) => setMarkedAs(e.target.value as MarkedAsFilter)}
              >
                <option value="unread">Unread ({counts.unread})</option>
                <option value="read">Read ({counts.read})</option>
                <option value="all">All ({counts.all})</option>
              </Select>
            </div>

            {/* Status */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Status
              </label>
              <Select
                aria-label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Status</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>

            {/* State */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                State
              </label>
              <Select
                aria-label="State"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
              >
                <option value="ALL">All States</option>
                {availableStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>

            {/* By Date */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                By Date
              </label>
              <Select
                aria-label="By Date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="last7">Last 7 Days</option>
                <option value="last30">Last 30 Days</option>
              </Select>
            </div>

            {/* Assigned */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Assigned
              </label>
              <Select
                aria-label="Assigned"
                value={assignedFilter}
                onChange={(e) => setAssignedFilter(e.target.value)}
              >
                <option value="all">All Assigned</option>
                <option value="latest_batch">Latest Batch</option>
              </Select>
            </div>

            {/* Lead Source */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Lead Source
              </label>
              <Select
                aria-label="Lead Source"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <option value="ALL">All Sources</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </Select>
            </div>

            {/* Product (synced with horizontal tabs) */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Product
              </label>
              <Select
                aria-label="Product"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
              >
                <option value="ALL">All Products</option>
                {productTabs.map((tab) => (
                  <option key={tab.id} value={tab.id}>
                    {tab.name}
                  </option>
                ))}
              </Select>
            </div>

            {/* Search & Reset */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Search
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-3 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Name / Phone"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 text-xs"
                  />
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleResetFilters}
                  title="Reset filters"
                  aria-label="Reset filters"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Leads Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lead</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>State / Source</TableHead>
                <TableHead>Marked</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                    Loading leads...
                  </TableCell>
                </TableRow>
              ) : leads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                    No {markedAs === 'all' ? '' : markedAs} leads found for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                leads.map((lead) => (
                  <TableRow
                    key={lead.assignmentId}
                    className={cn(!lead.isRead && 'bg-slate-50/70 font-medium')}
                  >
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => handleOpenLead(lead)}
                        className="text-left hover:underline"
                      >
                        <div className="font-medium text-slate-900">{lead.name}</div>
                        <div className="text-xs text-slate-500">{lead.email || '—'}</div>
                      </button>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {lead.phone ? (
                        <a href={phoneLink(lead.phone)} className="text-blue-700 underline underline-offset-2 hover:text-blue-900" aria-label={`Call ${lead.name} at ${lead.phone}`}>
                          {lead.phone}
                        </a>
                      ) : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{lead.productGroupName}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      <div>{lead.state || '—'}</div>
                      <div className="text-slate-400">{lead.source || '—'}</div>
                    </TableCell>
                    <TableCell>
                      {lead.isRead ? (
                        <Badge variant="secondary" className="gap-1">
                          <MailOpen className="h-3 w-3" />
                          Read
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="gap-1">
                          <Mail className="h-3 w-3" />
                          Unread
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="w-44">
                      <Select
                        value={lead.status}
                        onChange={(e) =>
                          handleStatusChange(lead.assignmentId, e.target.value as LeadStatus)
                        }
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenLead(lead)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Open
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Lead Detail Dialog — opening marks lead as Read */}
      <Dialog
        open={Boolean(activeLead)}
        onClose={() => setActiveLead(null)}
        title={activeLead?.name ?? 'Lead Details'}
        description={
          activeLead
            ? `${activeLead.mainGroup} → ${activeLead.productGroupName} · ${
                activeLead.isRead ? 'Marked as Read' : 'Unread'
              }`
            : undefined
        }
        className="max-w-lg"
      >
        {activeLead && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                {activeLead.phone ? (
                  <a href={phoneLink(activeLead.phone)} className="inline-flex items-center gap-1 font-mono font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
                    <PhoneCall className="h-3.5 w-3.5" /> {activeLead.phone}
                  </a>
                ) : <p className="font-mono font-medium text-slate-900">—</p>}
              </div>
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="font-medium text-slate-900">{activeLead.email || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">State</p>
                <p className="text-slate-800">{activeLead.state || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Lead Source</p>
                <p className="text-slate-800">{activeLead.source || '—'}</p>
              </div>
            </div>

            {Object.keys(activeLead.customFields).length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Additional Fields
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-3 text-xs">
                  {Object.entries(activeLead.customFields).map(([k, v]) => (
                    <div key={k}>
                      <span className="text-slate-500">{k}: </span>
                      <span className="font-medium text-slate-800">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Update Status
              </p>
              <Select
                value={activeLead.status}
                onChange={(e) =>
                  handleStatusChange(activeLead.assignmentId, e.target.value as LeadStatus)
                }
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {activeLead.phone && (
                <>
                  <Button variant="outline" onClick={() => void copyLeadPhone(activeLead.phone)}>
                    {copiedPhone === activeLead.phone ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedPhone === activeLead.phone ? 'Copied' : 'Copy Number'}
                  </Button>
                  <a href={phoneLink(activeLead.phone)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700">
                    <PhoneCall className="h-4 w-4" /> Call
                  </a>
                </>
              )}
              <Button variant="outline" onClick={() => setActiveLead(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
