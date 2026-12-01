import React, { useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard, Package, Layers, ClipboardList, ShoppingCart,
  Users, FileText, Percent, BarChart2, Phone, Settings, LogOut,
  Menu, X, Bell, AlertTriangle, Shield, Loader2, MessageSquare, Leaf,
  TrendingUp, Newspaper, Truck,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { productService, orderService, bulkRequestService, customerService } from '../../services';
import { useAuth, AuthContext } from '../../context/AuthContext';
import api, { setToken } from '../../lib/api';
import type { Profile } from '../../types';
import { AdminAIAssistant } from '../../components/admin/AdminAIAssistant';

// ─── Lazy admin page imports ──────────────────────────────────────────────────
import { lazy, Suspense } from 'react';
const AdminDashboard    = lazy(() => import('./AdminDashboard'));
const AdminProducts     = lazy(() => import('./AdminProducts'));
const AdminCategories   = lazy(() => import('./AdminCategories'));
const AdminInventory    = lazy(() => import('./AdminInventory'));
const AdminOrders       = lazy(() => import('./AdminOrders'));
const AdminCustomers    = lazy(() => import('./AdminCustomers'));
const AdminBulkRequests = lazy(() => import('./AdminBulkRequests'));
const AdminOffers       = lazy(() => import('./AdminOffers'));
const AdminReports      = lazy(() => import('./AdminReports'));
const AdminProductSalesReport = lazy(() => import('./AdminProductSalesReport'));
const AdminContact      = lazy(() => import('./AdminContact'));
const AdminAgents       = lazy(() => import('./AdminAgents'));
const AdminSettings     = lazy(() => import('./AdminSettings'));

// Admin accounts live in MongoDB now (role: 'admin' or 'manager' on the
// User document) — create one with `npm run seed:admin` inside backend/.
// Credentials are verified for real by POST /api/auth/admin/login.

type LoginStep = 'credentials' | 'otp' | 'denied';

// ─── Admin Login ──────────────────────────────────────────────────────────────
function AdminLogin({ onLogin }: { onLogin: () => void }) {
  const [step, setStep] = useState<LoginStep>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCredentials = async () => {
    if (!email || !password) { setError('Please enter both email/username and password.'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/admin/login', { email: email.trim().toLowerCase(), password });
      if (data.requiresOtp === false && data.data?.token) {
        setToken(data.data.token);
        onLogin();
        return;
      }
      if (data.email) {
        setEmail(data.email);
      }
      setStep('otp');
    } catch (err: any) {
      if (err.message?.toLowerCase().includes('denied') || err.message?.toLowerCase().includes('access')) {
        setStep('denied');
      } else {
        setError(err.message ?? 'Invalid email or password.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOtp = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/admin/verify-otp', { email: email.trim().toLowerCase(), otp });
      setToken(data.data.token);
      onLogin();
    } catch (err: any) {
      setError(err.message ?? 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'denied') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: '#0d2b12' }}>
        <div className="bg-white rounded-3xl shadow-2xl p-10 w-full max-w-sm text-center">
          <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Shield className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-red-600 font-semibold text-sm mb-2">Unauthorized User</p>
          <p className="text-gray-400 text-xs mb-6 leading-relaxed">
            The credentials you entered do not match any authorized administrator account.
            This access attempt has been logged.
          </p>
          <button
            onClick={() => { setStep('credentials'); setEmail(''); setPassword(''); setError(''); }}
            className="w-full border border-gray-200 text-gray-700 rounded-xl py-3 font-semibold hover:bg-gray-50 transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden" style={{ background: '#0d2b12' }}>
      <div className="absolute inset-0 opacity-10">
        <img src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1600&h=900&fit=crop" alt="" className="w-full h-full object-cover" />
      </div>
      <div className="relative z-10 bg-white rounded-3xl shadow-2xl p-10 w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2.5 mb-4">
            <div className="w-10 h-10 bg-green-700 rounded-xl flex items-center justify-center">
              <Leaf className="w-6 h-6 text-white" />
            </div>
            <div className="text-left">
              <div className="font-bold text-gray-900 leading-none" style={{ fontFamily: 'Georgia,serif' }}>VELAN TRADERS</div>
              <div className="text-green-600 text-xs font-semibold mt-0.5">Admin Portal</div>
            </div>
          </div>
          <h1 className="text-xl font-bold text-gray-900">
            {step === 'credentials' ? 'Admin Sign In' : 'First-Time OTP Verification'}
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            {step === 'credentials' ? 'Authorized personnel only' : `OTP sent to ${email}`}
          </p>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-6 flex items-start gap-2 text-xs text-amber-700">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          Restricted access. Unauthorized login attempts are monitored and logged.
        </div>

        {step === 'credentials' && (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Admin Email / Username</label>
              <input
                type="text" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="santhoshkumar060915"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500 bg-white"
                onKeyDown={(e) => e.key === 'Enter' && handleCredentials()}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Password</label>
              <input
                type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500 bg-white"
                onKeyDown={(e) => e.key === 'Enter' && handleCredentials()}
              />
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button
              onClick={handleCredentials} disabled={loading}
              className="w-full bg-green-700 text-white rounded-xl py-3 font-bold hover:bg-green-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Sign In to Admin Portal
            </button>
            <Link to="/login" className="block text-center text-xs text-gray-500 hover:text-green-700 hover:underline pt-2">
              ← Go to Main Website / Unified Login
            </Link>
          </div>
        )}

        {step === 'otp' && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-700">
              One-time verification code sent to <span className="font-semibold">{email}</span>.
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1.5">Enter 6-digit OTP</label>
              <input
                type="text" value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •" maxLength={6}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-center tracking-[0.4em] font-bold focus:outline-none focus:border-green-500 bg-white"
                onKeyDown={(e) => e.key === 'Enter' && otp.length === 6 && handleOtp()}
              />
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button
              onClick={handleOtp} disabled={loading || otp.length < 4}
              className="w-full bg-green-700 text-white rounded-xl py-3 font-bold hover:bg-green-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Verify & Enter Dashboard
            </button>
            <button onClick={() => { setStep('credentials'); setOtp(''); setError(''); }} className="w-full text-sm text-gray-400 hover:text-gray-600">
              ← Back
            </button>
          </div>
        )}

        <p className="text-center text-xs text-gray-300 mt-6">
          EcoCrisp Agromart · Admin Portal · {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}

// ─── Admin Nav Config ─────────────────────────────────────────────────────────
const ADMIN_NAV = [
  { path: '', label: 'Dashboard', label_ta: 'முகப்பு பலகை', icon: LayoutDashboard },
  { path: 'products', label: 'Products', label_ta: 'தயாரிப்புகள்', icon: Package },
  { path: 'categories', label: 'Categories', label_ta: 'வகைகள்', icon: Layers },
  { path: 'inventory', label: 'Inventory', label_ta: 'சரக்கு இருப்பு', icon: ClipboardList },
  { path: 'orders', label: 'Orders', label_ta: 'ஆர்டர்கள்', icon: ShoppingCart },
  { path: 'customers', label: 'Customers', label_ta: 'வாடிக்கையாளர்கள்', icon: Users },
  { path: 'agents', label: 'Delivery Agents', label_ta: 'டெலிவரி ஏஜெண்டுகள்', icon: Truck },
  { path: 'bulk', label: 'Bulk Requests', label_ta: 'மொத்த கோரிக்கைகள்', icon: FileText },
  { path: 'offers', label: 'Offers', label_ta: 'சலுகைகள்', icon: Percent },
  { path: 'product-sales', label: 'Product Sales Report', label_ta: 'விற்பனை அறிக்கை', icon: TrendingUp },
  { path: 'reports', label: 'Reports', label_ta: 'அறிக்கைகள்', icon: BarChart2 },
  { path: 'contact', label: 'Store Contact', label_ta: 'கடை தொடர்பு', icon: Phone },
  { path: 'settings', label: 'Settings', label_ta: 'அமைப்புகள்', icon: Settings },
];

import { useAdminSocket } from '../../hooks/useAdminSocket';
import { contactService } from '../../services';
import { AdminNotificationDropdown } from '../../components/admin/AdminNotificationDropdown';

// ─── Admin Shell (layout after login) ────────────────────────────────────────
function AdminShell({ adminName, adminEmail, onLogout }: {
  adminName: string; adminEmail: string; onLogout: () => void;
}) {
  const { lang, setLang } = useAuth();
  const [sideOpen, setSideOpen] = useState(false);
  const navigate = useNavigate();

  // Enable live Socket.io synchronization for all admin queries
  useAdminSocket(true);

  const { data: products = [] }     = useQuery({ queryKey: ['admin-products'], queryFn: () => productService.adminGetAll() });
  const { data: orders = [] }       = useQuery({ queryKey: ['admin-orders'],   queryFn: () => orderService.adminGetAll() });
  const { data: bulkReqs = [] }     = useQuery({ queryKey: ['admin-bulk'],     queryFn: () => bulkRequestService.adminGetAll() });
  const { data: contactMsgs = [] }  = useQuery({ queryKey: ['admin-contact-messages'], queryFn: () => contactService.adminGetAll() });
  const { data: customers = [] }    = useQuery({ queryKey: ['admin-customers'], queryFn: () => customerService.adminGetAll() });

  const pendingOrders = orders.filter((o) => o.status === 'placed').length;
  const pendingBulk   = bulkReqs.filter((r) => r.status === 'pending').length;
  const lowStock      = products.filter((p) => p.stock > 0 && p.stock < 10).length;
  const pendingContact = contactMsgs.filter((m) => m.status === 'pending').length;

  const [acknowledgedBadges, setAcknowledgedBadges] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('ecocrisp_admin_acknowledged_badges') || '{}');
    } catch {
      return {};
    }
  });

  const clearBadgeFor = (path: string) => {
    setAcknowledgedBadges((prev) => {
      const now = Date.now();
      const next = path === 'all'
        ? { orders: now, inventory: now, bulk: now, contact: now }
        : { ...prev, [path]: now };
      try {
        localStorage.setItem('ecocrisp_admin_acknowledged_badges', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const getBadge = (path: string) => {
    const ackTime = acknowledgedBadges[path];
    if (ackTime) {
      if (path === 'orders') {
        return orders.filter((o) => o.status === 'placed' && new Date(o.placed_at || o.created_at).getTime() > ackTime).length;
      }
      if (path === 'bulk') {
        return bulkReqs.filter((r) => r.status === 'pending' && new Date(r.created_at).getTime() > ackTime).length;
      }
      if (path === 'contact') {
        return contactMsgs.filter((m) => m.status === 'pending' && new Date(m.createdAt).getTime() > ackTime).length;
      }
      if (path === 'inventory') {
        return 0;
      }
    }
    if (path === 'orders')    return pendingOrders;
    if (path === 'bulk')      return pendingBulk;
    if (path === 'inventory') return lowStock;
    if (path === 'contact')   return pendingContact;
    return 0;
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Overlay */}
      {sideOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSideOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 flex flex-col transition-transform duration-300 lg:relative lg:translate-x-0 ${sideOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ background: '#0d2b12' }}>
        {/* Logo */}
        <div className="p-5 border-b flex-shrink-0" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
          <div className="flex items-center gap-2.5">
            <div className="bg-white rounded-lg px-2 py-1.5">
              <img src="/logo.png" alt="EcoCrisp Agromart" className="h-7 w-auto object-contain" />
            </div>
            <div className="text-green-400 text-xs font-semibold">Admin Portal</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const { path, icon: Icon } = item;
            const labelText = item.label;
            const badge = getBadge(path);
            const to = `/admin${path ? '/' + path : ''}`;
            return (
              <NavLink
                key={path}
                to={to}
                end={path === ''}
                onClick={() => {
                  setSideOpen(false);
                  if (path) clearBadgeFor(path);
                }}
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive ? 'bg-green-700 text-white shadow-sm' : 'text-white/50 hover:text-white hover:bg-white/10'
                  }`
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 truncate">{labelText}</span>
                {badge > 0 && (
                  <span className="w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold bg-red-500 text-white">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Admin info + logout */}
        <div className="p-4 border-t flex-shrink-0 space-y-2" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
          <div className="px-3 py-2 rounded-xl bg-white/5">
            <div className="text-xs text-white/40">Signed in as</div>
            <div className="text-xs text-green-300 font-semibold truncate">{adminEmail}</div>
            <div className="text-xs text-white/30">{adminName}</div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-white/50 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header */}
        <header className="bg-white border-b border-gray-100 px-4 sm:px-6 py-3.5 flex items-center justify-between flex-shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button onClick={() => setSideOpen(true)} className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-50">
              <Menu className="w-5 h-5 text-gray-500" />
            </button>
            <div>
              <h1 className="font-bold text-gray-900 text-sm">
                EcoCrisp Admin
              </h1>
              <p className="text-xs text-gray-400">
                Management Portal
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Interactive Admin Notification Dropdown */}
            <AdminNotificationDropdown
              orders={orders}
              products={products}
              bulkReqs={bulkReqs}
              contactMsgs={contactMsgs}
              customers={customers}
              onDismissBadge={clearBadgeFor}
            />
            <div className="w-8 h-8 bg-green-700 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-xs">
              {adminName[0]}
            </div>
            <span className="hidden sm:block text-sm font-semibold text-gray-800">{adminName}</span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          <Suspense fallback={
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 animate-spin text-green-600" />
            </div>
          }>
            <Routes>
              <Route index element={<AdminDashboard />} />
              <Route path="products/*" element={<AdminProducts />} />
              <Route path="categories" element={<AdminCategories />} />
              <Route path="inventory" element={<AdminInventory />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="customers" element={<AdminCustomers />} />
              <Route path="agents" element={<AdminAgents />} />
              <Route path="bulk" element={<AdminBulkRequests />} />
              <Route path="offers" element={<AdminOffers />} />
              <Route path="product-sales" element={<AdminProductSalesReport />} />
              <Route path="reports" element={<AdminReports />} />
              <Route path="contact" element={<AdminContact />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>



      <AdminAIAssistant />
    </div>
  );
}

// ─── Main AdminApp export ─────────────────────────────────────────────────────
export default function AdminApp() {
  const auth = useAuth();
  const { user, profile, loading, isAdmin, refreshProfile, signOut } = auth;
  const navigate = useNavigate();

  const handleLogin = async () => {
    await refreshProfile(); // pulls the freshly-authenticated admin's profile using the token we just stored
    toast.success('Welcome back!', { id: 'welcome-back', duration: 2500 });
  };

  const handleLogout = async () => {
    await signOut();
    toast.success('Signed out of Admin Portal.');
    navigate('/login', { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d2b12' }}>
        <Loader2 className="w-8 h-8 text-white animate-spin" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <AdminLogin onLogin={handleLogin} />;
  }

  return (
    <AdminShell adminName={profile?.full_name || 'Admin'} adminEmail={user.email || user.phone || 'admin'} onLogout={handleLogout} />
  );
}
