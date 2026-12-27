import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import AdminRoute from './routes/AdminRoute.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const PendingApprovalPage = lazy(() => import('./pages/PendingApprovalPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const OpdPage = lazy(() => import('./pages/OpdPage.jsx'));
const WardsPage = lazy(() => import('./pages/WardsPage.jsx'));
const PanchakarmaPage = lazy(() => import('./pages/PanchakarmaPage.jsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center" role="status">
      Loading...
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/pending" element={<PendingApprovalPage />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/opd" element={<OpdPage />} />
            <Route path="/wards" element={<WardsPage />} />
            <Route path="/panchakarma" element={<PanchakarmaPage />} />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminPage />
                </AdminRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
