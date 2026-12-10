import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, UserRound, AlertCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';

export function LoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError('Please enter your name and password.');
      return;
    }

    setLoading(true);
    try {
      const user = await login(identifier.trim(), password);
      navigate(user.role === 'ADMIN' ? '/admin' : '/user/my-leads', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            CRM Lead Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in to access your Admin or User workspace
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign In</CardTitle>
            <CardDescription>
              Enter your account credentials provided by your administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="identifier">Name or Email</Label>
                <div className="relative">
                  <UserRound className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="identifier"
                    type="text"
                    placeholder="Enter your name or email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="pl-9"
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    autoComplete="current-password"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {import.meta.env.DEV && <Card className="border-dashed bg-slate-50/70">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-600 mb-3">
              Direct Access (ID/Password bypassed in local dev):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={async () => {
                  setError(null);
                  setLoading(true);
                  try {
                    const admin = await login('admin@crm.local', 'Admin@123');
                    if (admin.role !== 'ADMIN') {
                      await logout();
                      setError('The seeded admin account is not configured as ADMIN. Run npm run seed in the backend folder, then try again.');
                      return;
                    }
                    navigate('/admin', { replace: true });
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not sign in as admin.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <span>Admin Demo</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  await login('b2b@crm.local', 'User@123');
                  navigate('/user/my-leads', { replace: true });
                }}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <span>B2B User</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  await login('b2c@crm.local', 'User@123');
                  navigate('/user/my-leads', { replace: true });
                }}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <span>B2C User</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
            </div>
          </CardContent>
        </Card>}
      </div>
    </div>
  );
}
