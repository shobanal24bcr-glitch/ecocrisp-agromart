import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Package, ShoppingCart, Users, TrendingUp, AlertTriangle,
  ArrowRight, Plus, Layers, Percent, Phone, FileText, BarChart2,
} from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { productService, orderService, bulkRequestService, customerService } from '../../services';
import { Card, EmptyState, Spinner, Badge, CustomerTierBadge } from '../../components/ui';
import { formatPrice, getStatusLabel, getCustomerTier, CustomerTier } from '../../utils';
import { useAuth } from '../../context/AuthContext';
import type { Order, Product } from '../../types';

const CHART_COLORS = ['#16a34a', '#22c55e', '#4ade80', '#d97706', '#7c3aed', '#0891b2'];

function StatCard({
  label, value, sub, icon: Icon, color, to,
}: {
  label: string; value: string | number; sub: string;
  icon: React.ElementType; color: string; to: string;
}) {
  return (
    <Link to={to}>
      <Card hover className="group">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-500 font-medium">{label}</p>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border group-hover:scale-110 transition-transform ${color}`}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
        <p className="text-2xl font-bold text-gray-900 mb-0.5">{value}</p>
        <p className="text-xs text-gray-400">{sub}</p>
      </Card>
    </Link>
  );
}

export default function AdminDashboard() {
  const { lang } = useAuth();
  const { data: products = [], isLoading: loadP } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => productService.adminGetAll(),
  });
  const { data: orders = [], isLoading: loadO } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => orderService.adminGetAll(),
  });
  const { data: bulkReqs = [] } = useQuery({
    queryKey: ['admin-bulk'],
    queryFn: () => bulkRequestService.adminGetAll(),
  });
  const { data: dbUsers = [] } = useQuery({
    queryKey: ['admin-db-users'],
    queryFn: () => customerService.adminGetAll(),
  });

  const isLoading = loadP || loadO;

  // Derived metrics — only real data, never fake
  const totalRevenue     = orders.reduce((s, o) => s + Number(o.total), 0);
  const publishedCount   = products.filter((p) => p.is_published).length;
  const pendingOrders    = orders.filter((o) => o.status === 'placed').length;
  const deliveredOrders  = orders.filter((o) => o.status === 'delivered').length;
  const uniqueCustomers  = Math.max(dbUsers.length, new Set(orders.map((o) => o.user_id || o.delivery_email)).size);
  const lowStock         = products.filter((p) => p.stock > 0 && p.stock < (p.low_stock_alert ?? 50));
  const pendingBulk      = bulkReqs.filter((r) => r.status === 'pending');

  // Compute customer tiers for recent orders
  const customerTiers = React.useMemo(() => {
    const map = new Map<string, { count: number; spent: number; lastOrder: string }>();
    orders.forEach((o) => {
      const email = o.delivery_email;
      const ex = map.get(email);
      const orderDate = o.placed_at ?? o.created_at;
      if (ex) {
        ex.count += 1;
        ex.spent += Number(o.total || 0);
        if (orderDate > ex.lastOrder) ex.lastOrder = orderDate;
      } else {
        map.set(email, { count: 1, spent: Number(o.total || 0), lastOrder: orderDate });
      }
    });

    const tierMap: Record<string, CustomerTier> = {};
    map.forEach((val, email) => {
      tierMap[email] = getCustomerTier(val.count, val.spent, val.lastOrder);
    });
    return tierMap;
  }, [orders]);

  // Monthly revenue — real data only
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const monthlyRevenue = (() => {
    const now = new Date();
    const m: Record<string, number> = {};
    orders.forEach((o) => {
      const d = new Date(o.placed_at ?? o.created_at);
      const key = MONTHS[d.getMonth()];
      m[key] = (m[key] ?? 0) + Number(o.total);
    });
    return MONTHS.slice(0, now.getMonth() + 1).map((month) => ({
      month, revenue: m[month] ?? 0,
    }));
  })();

  // Category breakdown
  const catData = (() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      const name = (p.category?.name ?? 'Uncategorised').split(' ')[0];
      counts[name] = (counts[name] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  })();

  // Order status breakdown
  const statusData = (() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const label = getStatusLabel(o.status);
      counts[label] = (counts[label] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  })();

  const isTa = lang === 'ta';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Alert row ──────────────────────────────────────────────────── */}
      {(pendingOrders > 0 || pendingBulk.length > 0 || lowStock.length > 0) && (
        <div className="grid sm:grid-cols-3 gap-4">
          {pendingOrders > 0 && (
            <Link to="/admin/orders" className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3 hover:bg-amber-100 transition-colors">
              <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <ShoppingCart className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="font-bold text-amber-900 text-sm">
                  {pendingOrders} {isTa ? 'நிலுவையில் உள்ள ஆர்டர்கள்' : `Pending Order${pendingOrders !== 1 ? 's' : ''}`}
                </p>
                <p className="text-xs text-amber-600">{isTa ? 'உறுதிப்படுத்தல் தேவை' : 'Requires confirmation'}</p>
              </div>
            </Link>
          )}
          {pendingBulk.length > 0 && (
            <Link to="/admin/bulk" className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3 hover:bg-blue-100 transition-colors">
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <FileText className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="font-bold text-blue-900 text-sm">
                  {pendingBulk.length} {isTa ? 'மொத்த கோரிக்கைகள்' : `Bulk Request${pendingBulk.length !== 1 ? 's' : ''}`}
                </p>
                <p className="text-xs text-blue-600">{isTa ? 'விவசாயிகள் தொடர்புக்காக காத்திருக்கின்றனர்' : 'Farmers awaiting contact'}</p>
              </div>
            </Link>
          )}
          {lowStock.length > 0 && (
            <Link to="/admin/inventory" className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3 hover:bg-red-100 transition-colors">
              <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="font-bold text-red-900 text-sm">
                  {lowStock.length} {isTa ? 'குறைந்த இருப்பு தயாரிப்புகள்' : `Low Stock Item${lowStock.length !== 1 ? 's' : ''}`}
                </p>
                <p className="text-xs text-red-600">{isTa ? 'அளவுக்கு கீழ் உள்ளது' : 'Below threshold'}</p>
              </div>
            </Link>
          )}
        </div>
      )}

      {/* ── KPI Cards ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label={isTa ? 'வெளியிடப்பட்ட தயாரிப்புகள்' : 'Published Products'}
          value={publishedCount}
          sub={isTa ? `${products.length} மொத்தம் · ${products.length - publishedCount} வரைவு` : `${products.length} total · ${products.length - publishedCount} drafts`}
          icon={Package} color="bg-blue-50 text-blue-600 border-blue-100" to="/admin/products" />
        <StatCard
          label={isTa ? 'மொத்த ஆர்டர்கள்' : 'Total Orders'}
          value={orders.length}
          sub={isTa ? `${pendingOrders} நிலுவை · ${deliveredOrders} வழங்கப்பட்டது` : `${pendingOrders} pending · ${deliveredOrders} delivered`}
          icon={ShoppingCart} color="bg-green-50 text-green-600 border-green-100" to="/admin/orders" />
        <StatCard
          label={isTa ? 'மொத்த வாடிக்கையாளர்கள்' : 'Total Customers'}
          value={uniqueCustomers}
          sub={dbUsers.length > 0 ? (isTa ? `${dbUsers.length} பதிவு கணக்குகள்` : `${dbUsers.length} registered accounts`) : (isTa ? 'பதிவுசெய்த வாடிக்கையாளர்கள்' : 'Registered customers')}
          icon={Users} color="bg-purple-50 text-purple-600 border-purple-100" to="/admin/customers" />
        <StatCard
          label={isTa ? 'மொத்த வருவாய்' : 'Total Revenue'}
          value={totalRevenue > 0 ? formatPrice(totalRevenue) : '₹0'}
          sub={isTa ? `${deliveredOrders} ஆர்டர்கள் வழங்கப்பட்டன` : `${deliveredOrders} orders delivered`}
          icon={TrendingUp} color="bg-amber-50 text-amber-600 border-amber-100" to="/admin/reports" />
      </div>

      {/* ── Charts ─────────────────────────────────────────────────────── */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Revenue chart */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-bold text-gray-900">{isTa ? 'வருவாய் கண்ணோட்டம்' : 'Revenue Overview'}</h2>
              <p className="text-xs text-gray-400 mt-0.5">{isTa ? 'உண்மையான ஆர்டர்களின் மாதாந்திர வருவாய்' : 'Monthly revenue from actual orders'}</p>
            </div>
            <span className="text-xs text-gray-400 bg-gray-50 px-3 py-1 rounded-full">{new Date().getFullYear()}</span>
          </div>
          {orders.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-center">
              <BarChart2 className="w-10 h-10 text-gray-200 mb-3" />
              <p className="font-semibold text-gray-500 text-sm">{isTa ? 'விற்பனை தரவு எதுவும் இல்லை' : 'No Sales Data Yet'}</p>
              <p className="text-xs text-gray-400 mt-1">{isTa ? 'ஆர்டர்கள் பெறப்பட்டதும் வரைபடம் தோன்றும்' : 'Chart will populate once orders are placed'}</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={monthlyRevenue} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#1f2937', fontWeight: 600 }} axisLine={{ stroke: '#1f2937', strokeWidth: 1.5 }} tickLine={{ stroke: '#1f2937' }} />
                <YAxis tick={{ fontSize: 11, fill: '#1f2937', fontWeight: 600 }} tickFormatter={(v) => v > 0 ? `₹${(v / 1000).toFixed(0)}k` : '₹0'} axisLine={{ stroke: '#1f2937', strokeWidth: 1.5 }} tickLine={{ stroke: '#1f2937' }} />
                <Tooltip formatter={(v: number) => [`₹${v.toLocaleString()}`, isTa ? 'வருவாய்' : 'Revenue']} contentStyle={{ borderRadius: 12, border: '1px solid #1f2937', background: '#111827', color: '#fff' }} />
                <Bar dataKey="revenue" fill="#86efac" stroke="#1f2937" strokeWidth={1.5} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Product category pie */}
        <Card>
          <h2 className="font-bold text-gray-900 mb-4">{isTa ? 'வகை வாரியாக தயாரிப்புகள்' : 'Products by Category'}</h2>
          {catData.length === 0 ? (
            <EmptyState icon={<Layers className="w-7 h-7" />} title={isTa ? 'தயாரிப்புகள் இல்லை' : 'No products yet'} />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={catData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value">
                    {catData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-3">
                {catData.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span className="text-gray-600">{isTa ? (d.name === 'Organic Fertilizer' ? 'இயற்கை உரம்' : d.name === 'Growing Media' ? 'வளர்ப்பு ஊடகம்' : d.name) : d.name}</span>
                    </div>
                    <span className="font-bold text-gray-800">{d.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* ── Recent Orders + Quick Actions ─────────────────────────────── */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900">{isTa ? 'சமீபத்திய ஆர்டர்கள்' : 'Recent Orders'}</h2>
            <Link to="/admin/orders" className="text-xs text-green-700 hover:underline font-medium">
              {isTa ? 'அனைத்தும் காண்க →' : 'View all →'}
            </Link>
          </div>
          {orders.length === 0 ? (
            <div className="py-8 text-center">
              <ShoppingCart className="w-8 h-8 text-gray-200 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-500">{isTa ? 'ஆர்டர்கள் எதுவும் இல்லை' : 'No Orders Yet'}</p>
              <p className="text-xs text-gray-400 mt-1">{isTa ? 'வாடிக்கையாளர் ஆர்டர்கள் இங்கு தோன்றும்' : 'Customer orders will appear here'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {[...orders].reverse().slice(0, 5).map((o: Order) => (
                <div key={o.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div>
                    <p className="text-xs font-mono font-bold text-green-700">{o.order_number}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="text-sm font-medium text-gray-800">{o.delivery_name}</p>
                      <CustomerTierBadge tier={customerTiers[o.delivery_email] || 'silver'} size="xs" />
                    </div>
                    <p className="text-xs text-gray-400">{o.placed_at ? new Date(o.placed_at).toLocaleDateString('en-IN') : ''}</p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                      o.status === 'delivered' ? 'bg-green-50 text-green-700 border-green-200' :
                      o.status === 'placed'    ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                      o.status === 'cancelled' ? 'bg-red-50 text-red-700 border-red-200' :
                      'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>{getStatusLabel(o.status, lang)}</span>
                    <p className="text-xs font-bold text-green-700 mt-1">{formatPrice(Number(o.total))}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <h2 className="font-bold text-gray-900 mb-4">{isTa ? 'விரைவு நடவடிக்கைகள்' : 'Quick Actions'}</h2>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: isTa ? '+ தயாரிப்பு சேர்க்க' : 'Add Product',    icon: Plus,         to: '/admin/products/new',  cls: 'bg-green-700 text-white hover:bg-green-800' },
                { label: isTa ? 'ஆர்டர்கள் காண்க' : 'View Orders',    icon: ShoppingCart, to: '/admin/orders',         cls: 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50' },
                { label: isTa ? 'வகைகள்' : 'Categories',     icon: Layers,       to: '/admin/categories',     cls: 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50' },
                { label: isTa ? 'சலுகை உருவாக்கு' : 'Create Offer',   icon: Percent,      to: '/admin/offers',         cls: 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50' },
                { label: isTa ? 'கடை தொடர்பு' : 'Edit Contact',   icon: Phone,        to: '/admin/contact',        cls: 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50' },
                { label: isTa ? 'அறிக்கைகள்' : 'Reports',        icon: BarChart2,    to: '/admin/reports',        cls: 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50' },
              ].map(({ label, icon: Icon, to, cls }) => (
                <Link key={to} to={to}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${cls}`}>
                  <Icon className="w-4 h-4" />{label}
                </Link>
              ))}
            </div>
          </Card>

          {lowStock.length > 0 && (
            <Card>
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h2 className="font-bold text-gray-900">{isTa ? 'குறைந்த இருப்பு எச்சரிக்கை' : 'Low Stock Alerts'}</h2>
              </div>
              <div className="space-y-2">
                {lowStock.slice(0, 4).map((p: Product) => (
                  <div key={p.id} className="flex items-center justify-between">
                    <p className="text-sm text-gray-800 truncate max-w-[170px]">
                      {isTa && p.name_ta ? p.name_ta : p.name}
                    </p>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                      p.stock < 20 ? 'bg-red-50 text-red-700 border-red-100' : 'bg-amber-50 text-amber-700 border-amber-100'
                    }`}>{p.stock} {isTa ? 'மீதம்' : 'left'}</span>
                  </div>
                ))}
                {lowStock.length > 4 && (
                  <Link to="/admin/inventory" className="text-xs text-green-700 hover:underline">
                    {isTa ? `+மேலும் ${lowStock.length - 4} →` : `+${lowStock.length - 4} more →`}
                  </Link>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
