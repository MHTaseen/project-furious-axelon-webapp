import * as React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/app/layout/AppShell';
import { HomePage } from '@/app/routes/HomePage';
import { MorePage } from '@/app/routes/MorePage';
import { NotFoundPage } from '@/app/routes/NotFoundPage';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/AuthProvider';
import { LoginPage } from '@/features/auth/components/LoginPage';
import { MfaGatePage } from '@/features/auth/components/MfaGatePage';
import { ResetPasswordPage } from '@/features/auth/components/ResetPasswordPage';

const ProductsPage = React.lazy(() =>
  import('@/features/products/ProductsPage').then((m) => ({
    default: m.ProductsPage,
  })),
);

const SellPage = React.lazy(() =>
  import('@/features/sell/SellPage').then((m) => ({
    default: m.SellPage,
  })),
);

const PurchasesPage = React.lazy(() =>
  import('@/features/purchases/PurchasesPage').then((m) => ({
    default: m.PurchasesPage,
  })),
);

const CustomersPage = React.lazy(() =>
  import('@/features/customers/CustomersPage').then((m) => ({
    default: m.CustomersPage,
  })),
);

const MoneyPage = React.lazy(() =>
  import('@/features/money/MoneyPage').then((m) => ({
    default: m.MoneyPage,
  })),
);

const ReportsPage = React.lazy(() =>
  import('@/features/reports/ReportsPage').then((m) => ({
    default: m.ReportsPage,
  })),
);

const SecuritySettingsPage = React.lazy(() =>
  import('@/features/settings/SecuritySettingsPage').then((m) => ({
    default: m.SecuritySettingsPage,
  })),
);

const StaffManagementPage = React.lazy(() =>
  import('@/features/settings/StaffManagementPage').then((m) => ({
    default: m.StaffManagementPage,
  })),
);

const RepairsPage = React.lazy(() =>
  import('@/features/repairs/RepairsPage').then((m) => ({
    default: m.RepairsPage,
  })),
);

const PublicCatalogPage = React.lazy(() =>
  import('@/features/catalog/PublicCatalogPage').then((m) => ({
    default: m.PublicCatalogPage,
  })),
);

function LoadingScreen() {
  return (
    <div className="bg-background flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4">
        <Skeleton className="mx-auto size-14 rounded-2xl" />
        <Skeleton className="mx-auto h-7 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function AppRoutes() {
  const { loading, session, profile, needsMfaSetup, needsMfaVerify, isPasswordRecovery } =
    useAuth();
  const location = useLocation();

  // Public Online Catalog (/catalog/:slug) is accessible without logging in
  if (location.pathname.startsWith('/catalog/')) {
    return (
      <React.Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/catalog/:slug" element={<PublicCatalogPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </React.Suspense>
    );
  }

  if (loading) {
    return <LoadingScreen />;
  }

  // Password recovery route (/reset-password or active PASSWORD_RECOVERY session)
  const inRecoveryFlow = isPasswordRecovery || location.pathname === '/reset-password';
  if (inRecoveryFlow) {
    if (!session || !profile) {
      return <ResetPasswordPage invalidLink />;
    }
    if (needsMfaSetup || needsMfaVerify) {
      return <MfaGatePage recoveryMode />;
    }
    return <ResetPasswordPage />;
  }

  if (!session || !profile) {
    return <LoginPage />;
  }

  if (needsMfaSetup || needsMfaVerify) {
    return <MfaGatePage />;
  }

  const isOwner = profile.role === 'owner';
  const canManage = profile.role === 'owner' || profile.role === 'manager';

  return (
    <AppShell>
      <React.Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/sell" element={<SellPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/repairs" element={<RepairsPage />} />
          <Route
            path="/purchases"
            element={canManage ? <PurchasesPage /> : <Navigate to="/" replace />}
          />
          <Route path="/money" element={canManage ? <MoneyPage /> : <Navigate to="/" replace />} />
          <Route
            path="/reports"
            element={canManage ? <ReportsPage /> : <Navigate to="/" replace />}
          />
          <Route path="/more" element={<MorePage />} />
          <Route
            path="/settings/staff"
            element={isOwner ? <StaffManagementPage /> : <Navigate to="/" replace />}
          />
          <Route path="/settings/security" element={<SecuritySettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </React.Suspense>
    </AppShell>
  );
}
