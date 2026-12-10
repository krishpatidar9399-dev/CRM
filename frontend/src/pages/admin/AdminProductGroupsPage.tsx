import { useState, useEffect, FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog } from '@/components/ui/dialog';
import type { MainGroup, ProductGroupRecord } from '@/types/crm';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function AdminProductGroupsPage() {
  const [groups, setGroups] = useState<ProductGroupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterGroup, setFilterGroup] = useState<'ALL' | MainGroup>('ALL');

  const [mainGroup, setMainGroup] = useState<MainGroup>('B2B');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductGroupRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function fetchProductGroups() {
    try {
      const res = await fetch(`${API_URL}/admin/product-groups`, { credentials: 'include' });
      const data = await res.json();
      if (res.ok && data.productGroups) {
        setGroups(data.productGroups);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchProductGroups();
  }, []);

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter a product group name.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/admin/product-groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mainGroup, name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || 'Failed to create product group.');
        return;
      }
      setGroups((prev) => [...prev, data.productGroup]);
      setName('');
    } catch {
      setError('Could not reach backend server.');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(pg: ProductGroupRecord) {
    const res = await fetch(`${API_URL}/admin/product-groups/${pg.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ isActive: !pg.isActive }),
    });
    if (res.ok) {
      setGroups((prev) =>
        prev.map((g) => (g.id === pg.id ? { ...g, isActive: !g.isActive } : g))
      );
    }
  }

  async function deleteProductGroup() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API_URL}/admin/product-groups/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || 'Failed to delete product group.');
        return;
      }
      setGroups((prev) => prev.filter((group) => group.id !== deleteTarget.id));
      setNotice(data.message || 'Product group deleted.');
      setDeleteTarget(null);
    } catch {
      setError('Could not reach backend server.');
    } finally {
      setDeleting(false);
    }
  }

  const visibleGroups =
    filterGroup === 'ALL' ? groups : groups.filter((g) => g.mainGroup === filterGroup);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Product Groups</h1>
        <p className="text-sm text-slate-500">
          Manage B2B and B2C product groups. Active products automatically appear in the User Panel.
        </p>
      </div>

      {notice && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</div>}
      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle>Create Product Group</CardTitle>
            <CardDescription>Examples: Liver, KS, Churn, RTO</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pg-main-group">Main Group</Label>
                <Select
                  id="pg-main-group"
                  value={mainGroup}
                  onChange={(e) => setMainGroup(e.target.value as MainGroup)}
                >
                  <option value="B2B">B2B</option>
                  <option value="B2C">B2C</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pg-name">Product Group Name</Label>
                <Input
                  id="pg-name"
                  placeholder="e.g. Liver"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                <Plus className="h-4 w-4" />
                {submitting ? 'Adding...' : 'Add Product Group'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Product Groups List</CardTitle>
              <CardDescription>{visibleGroups.length} product groups</CardDescription>
            </div>
            <div className="w-40">
              <Select
                value={filterGroup}
                onChange={(e) => setFilterGroup(e.target.value as 'ALL' | MainGroup)}
              >
                <option value="ALL">All Groups</option>
                <option value="B2B">B2B Only</option>
                <option value="B2C">B2C Only</option>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Main Group</TableHead>
                  <TableHead>Product Group</TableHead>
                  <TableHead>Total Leads</TableHead>
                  <TableHead>Available</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                      Loading product groups...
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleGroups.map((pg) => (
                    <TableRow key={pg.id}>
                      <TableCell>
                        <Badge variant="outline">{pg.mainGroup}</Badge>
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">{pg.name}</TableCell>
                      <TableCell>{pg.totalLeads.toLocaleString()}</TableCell>
                      <TableCell>{pg.availableLeads.toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge variant={pg.isActive ? 'success' : 'destructive'}>
                          {pg.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => toggleStatus(pg)}>
                            {pg.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button variant="destructive" size="sm" onClick={() => setDeleteTarget(pg)}>
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => deleting ? undefined : setDeleteTarget(null)}
        title="Delete Product Group"
        description={deleteTarget
          ? `Delete "${deleteTarget.mainGroup} → ${deleteTarget.name}"? Product groups with leads or import/fetch history cannot be deleted; deactivate those instead.`
          : undefined}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
          <Button variant="destructive" onClick={() => void deleteProductGroup()} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
