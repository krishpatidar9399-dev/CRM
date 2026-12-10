import { useEffect, useMemo, useState, FormEvent } from 'react';
import { KeyRound, Search, UserCheck, Users, UserX, LogIn, ShieldCheck, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import type { UserRecord } from '@/types/crm';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function AdminHRPage() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [returningToAdmin, setReturningToAdmin] = useState(false);
  const [detailsUser, setDetailsUser] = useState<UserRecord | null>(null);
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/admin/users`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not load users.');
      setUsers(data.users ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach backend server.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadUsers(); }, []);

  const normalUsers = users.filter((user) => user.role === 'USER');
  const activeCount = normalUsers.filter((user) => user.isActive).length;
  const inactiveCount = normalUsers.length - activeCount;
  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      user.name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query)
    );
  }, [users, search]);

  async function openAsUser(user: UserRecord) {
    setOpeningUserId(user.id);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/admin/users/${user.id}/open-as`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not open this user account.');
      await refreshUser();
      navigate('/user', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this user account.');
    } finally {
      setOpeningUserId(null);
    }
  }

  async function returnToAdmin() {
    setReturningToAdmin(true);
    setError(null);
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
      setError(err instanceof Error ? err.message : 'Could not return to Admin.');
    } finally {
      setReturningToAdmin(false);
    }
  }

  async function handleResetPassword(event: FormEvent) {
    event.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }

    setResetting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API_URL}/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not reset password.');
      setNotice(data.message || `Password reset for ${resetTarget.name}.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setResetting(false);
    }
  }

  async function handleDeleteUser() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API_URL}/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not delete this user.');
      setNotice(data.message || `Deleted user account for ${deleteTarget.name}.`);
      setDeleteTarget(null);
      setDetailsUser(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this user.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">HR</h1>
        <p className="text-sm text-slate-500">Account activity, password resets, and audited user access.</p>
      </div>

      {error && (
        <div className="mb-4 flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <span>{error}</span>
          {error.includes('Return to the Admin account') && (
            <Button type="button" size="sm" onClick={() => void returnToAdmin()} disabled={returningToAdmin}>
              <ShieldCheck className="h-4 w-4" />
              {returningToAdmin ? 'Returning...' : 'Return to Admin'}
            </Button>
          )}
        </div>
      )}
      {notice && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex items-center gap-3 p-5"><Users className="h-5 w-5 text-slate-500" /><div><p className="text-xs text-slate-500">Total Users</p><p className="text-xl font-bold">{normalUsers.length}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-5"><UserCheck className="h-5 w-5 text-emerald-600" /><div><p className="text-xs text-slate-500">Active</p><p className="text-xl font-bold">{activeCount}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-5"><UserX className="h-5 w-5 text-red-600" /><div><p className="text-xs text-slate-500">Inactive</p><p className="text-xl font-bold">{inactiveCount}</p></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>User Accounts</CardTitle>
            <CardDescription>Passwords are stored as secure hashes and cannot be viewed. Admins can reset them.</CardDescription>
          </div>
          <div className="relative w-full sm:max-w-64">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input placeholder="Search name or email..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role / Group</TableHead>
              <TableHead>Status</TableHead><TableHead>Password</TableHead><TableHead className="text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">Loading user accounts...</TableCell></TableRow>
              ) : filteredUsers.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-500">No user accounts found.</TableCell></TableRow>
              ) : filteredUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => setDetailsUser(user)}
                      className="font-medium text-slate-900 hover:text-blue-700 hover:underline"
                      aria-label={`View details for ${user.name}`}
                    >
                      {user.name}
                    </button>
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell><div>{user.role}</div><div className="text-xs text-slate-500">{user.mainGroup ?? '—'}</div></TableCell>
                  <TableCell><Badge variant={user.isActive ? 'success' : 'destructive'}>{user.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                  <TableCell><Badge variant="outline">Secure hash</Badge></TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => { setResetTarget(user); setNewPassword(''); setError(null); }}>
                        <KeyRound className="h-3.5 w-3.5" /> Reset
                      </Button>
                      {user.role === 'USER' && (
                        <>
                          <Button size="sm" onClick={() => void openAsUser(user)} disabled={!user.isActive || openingUserId !== null}>
                            <LogIn className="h-3.5 w-3.5" />
                            {openingUserId === user.id ? 'Opening...' : 'Open as'}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setDeleteTarget(user)}
                            disabled={deleting}
                            aria-label={`Delete ${user.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(detailsUser)}
        onClose={() => setDetailsUser(null)}
        title="User account details"
        description={detailsUser ? `Account information for ${detailsUser.name}.` : undefined}
      >
        {detailsUser && (
          <div className="space-y-4">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Full name</dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">{detailsUser.name}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Email address</dt>
                <dd className="mt-1 break-all text-sm font-medium text-slate-900">{detailsUser.email}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Role / Main group</dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">
                  {detailsUser.role} / {detailsUser.mainGroup ?? '—'}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Account status</dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">{detailsUser.isActive ? 'Active' : 'Inactive'}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2">
                <dt className="text-xs text-slate-500">Account created</dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">
                  {new Date(detailsUser.createdAt).toLocaleString()}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm font-medium text-amber-950">Password can’t be viewed</p>
              <p className="mt-1 text-sm text-amber-800">
                The current password is stored as a one-way secure hash. Use Reset password to set a new one.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDetailsUser(null)}>Close</Button>
              {detailsUser.role === 'USER' && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setDeleteTarget(detailsUser);
                    setDetailsUser(null);
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Delete User
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  const user = detailsUser;
                  setDetailsUser(null);
                  setResetTarget(user);
                  setNewPassword('');
                  setError(null);
                }}
              >
                <KeyRound className="h-4 w-4" /> Reset Password
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => deleting ? undefined : setDeleteTarget(null)}
        title="Delete user account?"
        description={deleteTarget ? `This will permanently delete ${deleteTarget.name} (${deleteTarget.email}) if the account has no lead or audit history.` : undefined}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Accounts with assigned leads, imports, fetch batches, or audit history are protected. Deactivate those accounts to keep their records.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={() => void handleDeleteUser()} disabled={deleting}>
              <Trash2 className="h-4 w-4" /> {deleting ? 'Deleting...' : 'Delete User'}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(resetTarget)}
        onClose={() => resetting ? undefined : setResetTarget(null)}
        title="Reset user password"
        description={resetTarget ? `Set a new password for ${resetTarget.name}. The old password cannot be recovered.` : undefined}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hr-new-password">New password</Label>
            <Input id="hr-new-password" type="password" autoComplete="new-password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setResetTarget(null)} disabled={resetting}>Cancel</Button>
            <Button type="submit" disabled={resetting}>{resetting ? 'Saving...' : 'Set New Password'}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
