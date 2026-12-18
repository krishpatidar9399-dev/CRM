import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { LoginPage } from '@/pages/LoginPage';
import { AdminLayout } from '@/layouts/AdminLayout';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminProductGroupsPage } from '@/pages/admin/AdminProductGroupsPage';
import { AdminUploadLeadsPage } from '@/pages/admin/AdminUploadLeadsPage';
import { AdminLeadInventoryPage } from '@/pages/admin/AdminLeadInventoryPage';
import { AdminFetchingLimitsPage } from '@/pages/admin/AdminFetchingLimitsPage';
import { AdminHRPage } from '@/pages/admin/AdminHRPage';
import { AdminMISPage } from '@/pages/admin/AdminMISPage';
import { AdminAutoDialerPage } from '@/pages/admin/AdminAutoDialerPage';
import { UserLayout } from '@/layouts/UserLayout';
import { UserDashboardPage } from '@/pages/user/UserDashboardPage';
import { UserAddLeadsPage } from '@/pages/user/UserAddLeadsPage';
import { UserMyLeadsPage } from '@/pages/user/UserMyLeadsPage';
import { ProtectedRoute } from '@/components/ProtectedRoute';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute allowedRole="ADMIN" />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="product-groups" element={<AdminProductGroupsPage />} />
              <Route path="upload-leads" element={<AdminUploadLeadsPage />} />
              <Route path="lead-inventory" element={<AdminLeadInventoryPage />} />
              <Route path="fetching-limits" element={<AdminFetchingLimitsPage />} />
              <Route path="hr" element={<AdminHRPage />} />
              <Route path="mis" element={<AdminMISPage />} />
              <Route path="auto-dialer" element={<AdminAutoDialerPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRole="USER" />}>
            <Route path="/user" element={<UserLayout />}>
              <Route index element={<UserDashboardPage />} />
              <Route path="add-leads" element={<UserAddLeadsPage />} />
              <Route path="my-leads" element={<UserMyLeadsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
