import React, { Suspense, lazy, Component, ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { PageLoader, Spinner } from './components/ui';

// ─── Error boundary ───────────────────────────────────────────────────────────
// Catches any render-time crash and shows it on screen instead of a blank page.
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('EcoCrisp app crashed:', error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f9fafb', padding: 24 }}>
          <div style={{ maxWidth: 560, width: '100%', background: '#fff', borderRadius: 16, border: '1px solid #fecaca', padding: 32 }}>
            <h1 style={{ color: '#b91c1c', fontSize: 20, fontWeight: 700, margin: 0 }}>Something went wrong</h1>
            <p style={{ color: '#6b7280', fontSize: 14, marginTop: 8 }}>
              The app hit an unexpected error. Check the browser console (F12) for the full stack trace.
            </p>
            <pre style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: 14, fontSize: 12, color: '#7f1d1d', overflowX: 'auto', marginTop: 16 }}>
              {this.state.error.message}
            </pre>
            <button
              onClick={() => window.location.reload()}
              style={{ marginTop: 16, background: '#166534', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 20px', fontWeight: 600, cursor: 'pointer' }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Backend setup screen ──────────────────────────────────────────────────
// Shown instead of the app when the backend API can't be reached yet.
function BackendSetupScreen() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0d2b12', padding: 24 }}>
      <div style={{ maxWidth: 560, width: '100%', background: '#fff', borderRadius: 20, padding: 36 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <div style={{ width: 40, height: 40, background: '#166534', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700 }}>🌿</div>
          <div>
            <div style={{ fontWeight: 700, fontFamily: 'Georgia, serif', color: '#111827' }}>ECO CRISP</div>
            <div style={{ fontSize: 12, color: '#16a34a' }}>Setup Required</div>
          </div>
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: '#111827', margin: 0 }}>Can't reach the backend API</h1>
        <p style={{ color: '#6b7280', fontSize: 14, marginTop: 10, lineHeight: 1.6 }}>
          The app can't connect to the Express + MongoDB backend yet, so it's showing this screen instead of a blank page.
          Follow these steps:
        </p>
        <ol style={{ color: '#374151', fontSize: 14, lineHeight: 1.9, paddingLeft: 20, marginTop: 12 }}>
          <li>Install <b>MongoDB Community Server</b> locally, or create a free cluster at <a href="https://www.mongodb.com/cloud/atlas" target="_blank" rel="noreferrer" style={{ color: '#16a34a' }}>MongoDB Atlas</a></li>
          <li>In the <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>backend</code> folder, copy <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>.env.example</code> to <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>.env</code> and set <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>MONGODB_URI</code></li>
          <li>Run <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>npm install</code> then <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>npm run dev</code> inside <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>backend</code></li>
          <li>Create your first admin with <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>npm run seed:admin -- you@email.com yourpassword</code> (from inside <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>backend</code>)</li>
          <li>In this project's root folder, make sure <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>.env</code> has <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 6 }}>VITE_API_URL=http://localhost:5000/api</code></li>
          <li>Reload this page once the backend terminal shows "EcoCrisp API running on port 5000"</li>
        </ol>
      </div>
    </div>
  );
}

// ─── Lazy loaded pages ────────────────────────────────────────────────────────
// Customer
const HomePage        = lazy(() => import('./pages/customer/HomePage'));
const ProductsPage    = lazy(() => import('./pages/customer/ProductsPage'));
const ProductDetail   = lazy(() => import('./pages/customer/ProductDetail'));
const CartPage        = lazy(() => import('./pages/customer/CartPage'));
const WishlistPage    = lazy(() => import('./pages/customer/WishlistPage'));
const CheckoutPage    = lazy(() => import('./pages/customer/CheckoutPage'));
const OrdersPage      = lazy(() => import('./pages/customer/OrdersPage'));
const OrderTracking   = lazy(() => import('./pages/customer/OrderTracking'));
const ProfilePage     = lazy(() => import('./pages/customer/ProfilePage'));
const ContactPage     = lazy(() => import('./pages/customer/ContactPage'));
const BulkRequestPage = lazy(() => import('./pages/customer/BulkRequestPage'));
const PoliciesPage    = lazy(() => import('./pages/customer/PoliciesPage'));

// Auth
const LoginPage    = lazy(() => import('./pages/customer/LoginPage'));
const RegisterPage = lazy(() => import('./pages/customer/RegisterPage'));
const ForgotPage   = lazy(() => import('./pages/customer/ForgotPasswordPage'));

// Community
const CommunityPage   = lazy(() => import('./pages/community/CommunityPage'));
const PostDetailPage  = lazy(() => import('./pages/community/PostDetailPage'));
const CreatePostPage  = lazy(() => import('./pages/community/CreatePostPage'));

// News
const NewsPage        = lazy(() => import('./pages/news/NewsPage'));
const ArticleDetail   = lazy(() => import('./pages/news/ArticleDetail'));

// Admin (hidden — only via /#/admin hash)
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

// Delivery Portal (Mobile-first portal for delivery personnel)
const DeliveryLogin = lazy(() => import('./pages/delivery/DeliveryLogin'));
const DeliveryDashboard = lazy(() => import('./pages/delivery/DeliveryDashboard'));

// ─── Query Client ─────────────────────────────────────────────────────────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 5,           // 5 seconds
      gcTime: 1000 * 60 * 30,        // 30 min
      retry: 1,
      refetchOnWindowFocus: true,    // Refetches automatically when switching back to browser from Compass
    },
  },
});

// ─── Route guards ─────────────────────────────────────────────────────────────
function RequireAuth() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function RequireAdmin() {
  const { isAdmin, isAuthenticated, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">🚫</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-500 text-sm">You are not authorized to view this page.</p>
        </div>
      </div>
    );
  }
  return <Outlet />;
}

function GuestOnly() {
  const { isAuthenticated, isAdmin, profile, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (isAuthenticated) {
    if (isAdmin) return <Navigate to="/admin" replace />;
    if (profile?.role === 'delivery_agent') return <Navigate to="/delivery" replace />;
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

import { PlantDoctorWidget } from './components/chatbot/PlantDoctorWidget';
import { useCustomerSocket } from './hooks/useCustomerSocket';

// ─── Customer Layout ──────────────────────────────────────────────────────────
function CustomerLayout() {
  useCustomerSocket(true);

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <Spinner size="lg" />
          </div>
        }>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <PlantDoctorWidget />
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Customer routes */}
        <Route element={<CustomerLayout />}>
          {/* Public */}
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:slug" element={<ProductDetail />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/community/:id" element={<PostDetailPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/news/:slug" element={<ArticleDetail />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/bulk-request" element={<BulkRequestPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/track" element={<OrderTracking />} />
          <Route path="/track/:orderId" element={<OrderTracking />} />

          {/* Auth */}
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPage />} />
          </Route>

          {/* Protected */}
          <Route element={<RequireAuth />}>
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/community/create" element={<CreatePostPage />} />
          </Route>
        </Route>

        {/* Admin — completely separate, no customer layout */}
        <Route path="/admin/*" element={
          <Suspense fallback={<PageLoader />}>
            <AdminApp />
          </Suspense>
        } />

        {/* Delivery Agent Portal — Standalone Mobile PWA UI */}
        <Route path="/delivery/login" element={<Navigate to="/login" replace />} />
        <Route path="/delivery" element={
          <Suspense fallback={<PageLoader />}>
            <DeliveryDashboard />
          </Suspense>
        } />

        {/* 404 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default function App() {
  // Show a clear setup screen instead of a blank page when the backend
  // API can't be reached yet (was: checking Supabase env vars synchronously;
  // now we actually ping the backend, since there's no env var that alone
  // proves MongoDB + Express are up).
  const [backendStatus, setBackendStatus] = React.useState<'checking' | 'ok' | 'down'>('checking');

  React.useEffect(() => {
    const apiBase = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000/api';
    fetch(`${apiBase}/health`)
      .then((r) => setBackendStatus(r.ok ? 'ok' : 'down'))
      .catch(() => setBackendStatus('down'));
  }, []);

  const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (backendStatus === 'checking' && isLocalhost) {
    return <PageLoader />;
  }
  // Only show backend setup screen on local development machine
  if (backendStatus === 'down' && isLocalhost) {
    return <BackendSetupScreen />;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppRoutes />
          <Toaster
            position="bottom-center"
            gutter={8}
            toastOptions={{
              duration: 2500,
              style: {
                borderRadius: '12px',
                background: '#166534',
                color: '#fff',
                fontSize: '14px',
                fontWeight: '600',
                padding: '10px 18px',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2)',
              },
              error: { duration: 3500, style: { background: '#dc2626', color: '#fff' } },
              success: { duration: 2500, style: { background: '#166534', color: '#fff' } },
            }}
          />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
