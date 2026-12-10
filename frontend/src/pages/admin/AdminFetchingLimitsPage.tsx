import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ProductGroupRecord } from '@/types/crm';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function AdminFetchingLimitsPage() {
  const [groups, setGroups] = useState<ProductGroupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/admin/product-groups`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setErrorNotice(data?.message || 'Could not load product groups.');
          return;
        }
        if (data.ok && Array.isArray(data.productGroups)) {
          setGroups(data.productGroups);
        }
      })
      .catch(() => setErrorNotice('Could not reach backend server.'))
      .finally(() => setLoading(false));
  }, []);

  function updateLimit(id: string, field: 'batchSize' | 'dailyLimit' | 'totalFetchLimit', value: string) {
    const minimum = field === 'totalFetchLimit' ? 0 : 1;
    const numeric = Math.max(minimum, Number(value) || minimum);
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, [field]: numeric } : g)));
  }

  async function handleSaveRow(pg: ProductGroupRecord) {
    setSavedNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`${API_URL}/admin/product-groups/${pg.id}/limits`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          batchSize: pg.batchSize,
          dailyLimit: pg.dailyLimit,
          totalFetchLimit: pg.totalFetchLimit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorNotice(data?.message || 'Failed to update limits.');
        return;
      }
      setSavedNotice(
        `Saved limits for ${pg.mainGroup} → ${pg.name} (Batch: ${pg.batchSize}, Daily: ${pg.dailyLimit}, Total per user: ${pg.totalFetchLimit || 'Unlimited'}).`
      );
    } catch {
      setErrorNotice('Could not reach backend server.');
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Fetching Limits</h1>
        <p className="text-sm text-slate-500">
          Configure batch size, daily limit, and lifetime fetch limit per user for each product group.
        </p>
      </div>

      {savedNotice && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700">
          {savedNotice}
        </div>
      )}
      {errorNotice && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {errorNotice}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Limits Configuration</CardTitle>
          <CardDescription>
            0 means no lifetime cap. Users must open all assigned leads and change every Pending status before fetching again.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Main Group</TableHead>
                <TableHead>Product Group</TableHead>
                <TableHead>Total Leads</TableHead>
                <TableHead>Batch Size</TableHead>
                <TableHead>Daily Limit (per user)</TableHead>
                <TableHead>Total Fetch Limit (per user)</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                    Loading product groups...
                  </TableCell>
                </TableRow>
              ) : groups.length === 0 ? (
                  <TableRow key="empty">
                    <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                      No product groups found. Add a product in Product Groups first.
                    </TableCell>
                  </TableRow>
                ) : groups.map((pg) => (
                  <TableRow key={pg.id}>
                    <TableCell>
                      <Badge variant="outline">{pg.mainGroup}</Badge>
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">{pg.name}</TableCell>
                    <TableCell>{pg.totalLeads.toLocaleString()}</TableCell>
                    <TableCell className="w-40">
                      <Input
                        type="number"
                        min={1}
                        value={pg.batchSize}
                        onChange={(e) => updateLimit(pg.id, 'batchSize', e.target.value)}
                      />
                    </TableCell>
                    <TableCell className="w-44">
                      <Input
                        type="number"
                        min={1}
                        value={pg.dailyLimit}
                        onChange={(e) => updateLimit(pg.id, 'dailyLimit', e.target.value)}
                      />
                    </TableCell>
                    <TableCell className="w-48">
                      <Input
                        type="number"
                        min={0}
                        value={pg.totalFetchLimit}
                        onChange={(e) => updateLimit(pg.id, 'totalFetchLimit', e.target.value)}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => handleSaveRow(pg)}>
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
