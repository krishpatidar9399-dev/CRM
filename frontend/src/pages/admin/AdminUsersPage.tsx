import { useState, useEffect, FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { MainGroup, UserRecord } from '@/types/crm';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function AdminUsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create user form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mainGroup, setMainGroup] = useState<MainGroup>('B2B');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/admin/users`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Could not load users.');
        setUsers(data.users ?? []);
      })
      .catch((err) => setFormError(err instanceof Error ? err.message : 'Could not load users.'))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!name.trim() || !email.trim() || password.length < 6) {
      setFormError('Please enter a name, valid email, and password (min 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/admin/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password, mainGroup }),
      });
      const data = await res.json();
      if (!res.ok) {
        const fieldErrors = data?.errors && typeof data.errors === 'object'
          ? Object.values(data.errors as Record<string, unknown>).flat().filter(Boolean).join(' ')
          : '';
        setFormError(fieldErrors || data?.message || 'Could not create user.');
        return;
      }
      setUsers((prev) => [data.user, ...prev]);
      setName('');
      setEmail('');
      setPassword('');
      setFormSuccess(`Created ${data.user.name}. They can sign in with their name and password.`);
    } catch {
      setFormError('Could not reach backend server.');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleUserStatus(user: UserRecord) {
    setFormError(null);
    try {
      const res = await fetch(`${API_URL}/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.message || 'Could not update user status.');
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
    } catch {
      setFormError('Could not reach backend server.');
    }
  }

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Users Management</h1>
        <p className="text-sm text-slate-500">
          Create normal user accounts, assign them to B2B or B2C, and manage active status.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* User Creation Form */}
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle>Create New User</CardTitle>
            <CardDescription>
              Users can only access product groups in their assigned main group.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateUser} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {formError}
                </div>
              )}
              {formSuccess && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                  {formSuccess}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="user-name">Full Name</Label>
                <Input
                  id="user-name"
                  placeholder="e.g. Aarav Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-email">Email Address (account record)</Label>
                <Input
                  id="user-email"
                  type="email"
                  placeholder="jeevan@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <p className="text-xs text-slate-500">Enter a complete email address, for example jeevan@gmail.com. The user signs in with their name and password.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-password">Initial Password</Label>
                <Input
                  id="user-password"
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-group">Main Group</Label>
                <Select
                  id="user-group"
                  value={mainGroup}
                  onChange={(e) => setMainGroup(e.target.value as MainGroup)}
                >
                  <option value="B2B">B2B</option>
                  <option value="B2C">B2C</option>
                </Select>
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                <Plus className="h-4 w-4" />
                {submitting ? 'Creating...' : 'Create User'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Users Table */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Existing Users</CardTitle>
              <CardDescription>{filteredUsers.length} users shown</CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Main Group</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-slate-500">
                      No users match your search.
                    </TableCell>
                  </TableRow>
                ) : loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-slate-500">Loading users...</TableCell>
                  </TableRow>
                ) : (
                  filteredUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium text-slate-900">{user.name}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{user.mainGroup}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.isActive ? 'success' : 'destructive'}>
                          {user.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleUserStatus(user)}
                        >
                          {user.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
