import { useEffect, useState } from 'react';
import { Download, Layers, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface UserProductGroup {
  id: string;
  name: string;
  mainGroup: string;
  batchSize: number;
  dailyLimit: number;
  totalFetchLimit: number;
  assignedCount: number;
  unreadCount: number;
  availableLeads: number;
  fetchedToday: number;
  pendingInBatch: number;
}

export function UserAddLeadsPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<UserProductGroup[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadGroups() {
    try {
      const res = await fetch(`${API_URL}/user/product-groups`, { credentials: 'include' });
      const data = await res.json();
      if (res.ok && data.productGroups) {
        setGroups(data.productGroups);
        if (!selectedId && data.productGroups.length > 0) {
          setSelectedId(data.productGroups[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGroups();
  }, []);

  const selectedGroup = groups.find((pg) => pg.id === selectedId);

  async function handleFetchLeads() {
    if (!selectedGroup) return;
    setFetching(true);
    setMessage(null);

    try {
      const res = await fetch(`${API_URL}/user/product-groups/${selectedGroup.id}/fetch`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data?.message || 'Could not fetch leads.' });
        return;
      }
      setMessage({ type: 'success', text: data.message });
      await loadGroups();
    } catch {
      setMessage({ type: 'error', text: 'Could not reach backend server.' });
    } finally {
      setFetching(false);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading product groups...</div>;
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add Leads</h1>
        <p className="text-sm text-slate-500">
          Select a product group in your <strong>{user?.mainGroup}</strong> workspace to fetch a new batch.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-6">
        {groups.map((pg) => {
          const isSelected = pg.id === selectedId;
          return (
            <button
              key={pg.id}
              type="button"
              onClick={() => {
                setSelectedId(pg.id);
                setMessage(null);
              }}
              className={`rounded-xl border p-4 text-left transition-all ${
                isSelected
                  ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Layers className={`h-4 w-4 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`} />
                <Badge variant={isSelected ? 'secondary' : 'outline'}>{pg.mainGroup}</Badge>
              </div>
              <div className="text-lg font-semibold">{pg.name}</div>
              <div className={`mt-1 text-xs ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                {pg.availableLeads.toLocaleString()} available leads
              </div>
            </button>
          );
        })}
      </div>

      {selectedGroup && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>
                  {selectedGroup.mainGroup} → {selectedGroup.name}
                </CardTitle>
                <CardDescription>Fetching rules and current status for this product group</CardDescription>
              </div>
              <Badge variant={selectedGroup.pendingInBatch > 0 || selectedGroup.unreadCount > 0 ? 'warning' : 'success'}>
                {selectedGroup.pendingInBatch > 0
                  ? `${selectedGroup.pendingInBatch} Pending in Current Batch`
                  : selectedGroup.unreadCount > 0
                    ? `${selectedGroup.unreadCount} Unread lead(s)`
                    : 'Ready to Fetch'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {message && (
              <div
                className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                  message.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {message.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <span>{message.text}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Available Leads</p>
                <p className="text-lg font-bold text-slate-900">
                  {selectedGroup.availableLeads.toLocaleString()}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Batch Size</p>
                <p className="text-lg font-bold text-slate-900">{selectedGroup.batchSize}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Daily Limit</p>
                <p className="text-lg font-bold text-slate-900">{selectedGroup.dailyLimit}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Fetched Today</p>
                <p className="text-lg font-bold text-slate-900">
                  {selectedGroup.fetchedToday} / {selectedGroup.dailyLimit}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Total Fetched</p>
                <p className="text-lg font-bold text-slate-900">
                  {selectedGroup.assignedCount.toLocaleString()}
                  {selectedGroup.totalFetchLimit > 0 && ` / ${selectedGroup.totalFetchLimit.toLocaleString()}`}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                You must open and update every lead before fetching again. Fetched leads stay assigned to you.
              </p>
              <Button
                onClick={handleFetchLeads}
                disabled={fetching || selectedGroup.pendingInBatch > 0 || selectedGroup.unreadCount > 0 || (selectedGroup.totalFetchLimit > 0 && selectedGroup.assignedCount >= selectedGroup.totalFetchLimit)}
              >
                <Download className="h-4 w-4" />
                {fetching ? 'Fetching...' : `Fetch Leads (${selectedGroup.batchSize})`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
