import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { BarChart2, ShoppingCart, Package, Users, ClipboardList, FileText, TrendingUp, Layers, PieChart as PieIcon, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { productService, orderService } from '../../services';
import { EmptyState, Spinner, Card } from '../../components/ui';
import { formatPrice, formatDate, getStatusLabel, getStatusBadgeClass } from '../../utils';
import { useAuth } from '../../context/AuthContext';
import type { Order, Product } from '../../types';
import { Link } from 'react-router-dom';

const TABS = [
  { id: 'sales',     label: 'Sales & Revenue',     icon: BarChart2    },
  { id: 'orders',    label: 'Orders',              icon: ShoppingCart },
  { id: 'products',  label: 'Products',            icon: Package      },
  { id: 'customers', label: 'Customers',           icon: Users        },
  { id: 'inventory', label: 'Inventory',           icon: ClipboardList},
];

const COLORS = ['#16a34a', '#22c55e', '#4ade80', '#d97706', '#7c3aed', '#0891b2'];
const PIE_COLORS = ['#15803d', '#22c55e', '#4ade80', '#eab308', '#f97316', '#3b82f6', '#8b5cf6'];

export default function AdminReports() {
  const { lang } = useAuth();
  const [activeTab, setActiveTab] = useState('sales');
  const [salesViewMode, setSalesViewMode] = useState<'monthly' | 'histogram'>('monthly');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const downloadRevenuePdf = async () => {
    try {
      setDownloadingPdf(true);
      const token = localStorage.getItem('token') || localStorage.getItem('auth_token') || '';
      const response = await fetch('/api/admin/assistant/export/sales-report?period=all', {
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
        },
      });
      if (!response.ok) throw new Error('Failed to generate PDF revenue report');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ecocrisp-revenue-report-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success('Revenue report PDF downloaded successfully!');
    } catch (err: any) {
      toast.error(err.message || 'Could not download revenue PDF');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const { data: products = [], isLoading: loadP } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => productService.adminGetAll(),
  });
  const { data: orders = [], isLoading: loadO } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => orderService.adminGetAll(),
  });

  const isLoading = loadP || loadO;
  const totalRevenue    = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const avgOrder        = orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0;
  const uniqueCustomers = new Set(orders.map((o) => o.delivery_email).filter(Boolean)).size;
  const delivered       = orders.filter((o) => o.status === 'delivered').length;
  const published       = products.filter((p) => p.is_published).length;
  const oos             = products.filter((p) => p.stock === 0);
  const lowStock        = products.filter((p) => p.stock > 0 && p.stock < 50);

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  // 1. Monthly Data
  const monthlyData = (() => {
    const m: Record<string, { revenue: number; orders: number }> = {};
    orders.forEach((o) => {
      const d = new Date(o.placed_at ?? o.created_at);
      if (isNaN(d.getTime())) return;
      const key = MONTHS[d.getMonth()];
      if (!m[key]) m[key] = { revenue: 0, orders: 0 };
      m[key].revenue += Number(o.total || 0);
      m[key].orders++;
    });

    const now = new Date();
    return MONTHS.slice(0, Math.max(now.getMonth() + 1, 8)).map((month) => ({
      xLabel: month,
      revenue: m[month]?.revenue ?? 0,
      frequency: m[month]?.orders ?? 0,
    }));
  })();

  // 2. Order Value Distribution (Pie Chart Data)
  const orderValuePieData = (() => {
    const bins = [
      { min: 0, max: 200, label: '₹0 - ₹200' },
      { min: 200, max: 500, label: '₹200 - ₹500' },
      { min: 500, max: 800, label: '₹500 - ₹800' },
      { min: 800, max: 1200, label: '₹800 - ₹1,200' },
      { min: 1200, max: 2000, label: '₹1,200 - ₹2,000' },
      { min: 2000, max: 5000, label: '₹2,000 - ₹5,000' },
      { min: 5000, max: Infinity, label: '₹5,000+' },
    ];

    const mapped = bins.map((bin) => {
      const matched = orders.filter((o) => {
        const val = Number(o.total || 0);
        return val >= bin.min && val < bin.max;
      });
      const revenue = matched.reduce((s, o) => s + Number(o.total || 0), 0);
      return {
        name: bin.label,
        value: matched.length,
        revenue,
      };
    });

    const activeBins = mapped.filter((b) => b.value > 0);
    return activeBins.length > 0 ? activeBins : mapped;
  })();

  const statusData = (() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const label = getStatusLabel(o.status);
      counts[label] = (counts[label] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  })();

  const exportCSV = () => {
    const headers = ['Order Number,Customer Name,Customer Email,Total (INR),Status,Date\n'];
    const rows = orders.map((o) =>
      `"${o.order_number}","${o.delivery_name || ''}","${o.delivery_email || ''}",${o.total},"${o.status}","${o.placed_at || o.created_at}"`
    );
    const blob = new Blob([...headers, ...rows.map((r) => r + '\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecocrisp_sales_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  const chartTitle =
    salesViewMode === 'monthly'
      ? 'Monthly Sales & Revenue Distribution (Bar Chart)'
      : 'Order Value Distribution (Pie Chart)';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia,serif' }}>
            Analytics & Reports
          </h1>
          <p className="text-sm text-gray-500 mt-1">Real-time sales, order distribution, and inventory metrics</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={downloadRevenuePdf}
            disabled={downloadingPdf}
            className="flex items-center gap-2 bg-green-700 text-white rounded-xl px-4 py-2.5 text-sm font-semibold hover:bg-green-800 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            title="Download full store revenue statement and transactions PDF"
          >
            <Download className="w-4 h-4" />
            {downloadingPdf ? 'Generating PDF...' : 'Download Revenue Report (PDF)'}
          </button>
          <Link
            to="/admin/product-sales"
            className="flex items-center gap-2 bg-emerald-700 text-white rounded-xl px-4 py-2.5 text-sm font-semibold hover:bg-emerald-800 transition-colors shadow-xs"
          >
            <TrendingUp className="w-4 h-4" /> Product Sales Report
          </Link>
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 bg-gray-900 text-white rounded-xl px-4 py-2.5 text-sm font-semibold hover:bg-gray-800 transition-colors shadow-xs"
          >
            <FileText className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          ['₹' + (totalRevenue > 0 ? totalRevenue.toLocaleString('en-IN') : '0'), 'Total Revenue', 'All time sales'],
          [orders.length, 'Total Orders', `${delivered} delivered`],
          [formatPrice(avgOrder), 'Avg. Order Value', 'Per transaction'],
          [uniqueCustomers, 'Unique Customers', 'Active accounts'],
        ].map(([val, lbl, period]) => (
          <div key={String(lbl)} className="bg-white rounded-2xl border border-gray-200/80 p-4.5 shadow-xs text-center">
            <p className="text-2xl font-extrabold text-green-700">{val}</p>
            <p className="text-xs font-semibold text-gray-800 mt-1">{lbl}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">{period}</p>
          </div>
        ))}
      </div>

      {/* Main Tabs */}
      <Card padding={false}>
        <div className="flex border-b border-gray-100 overflow-x-auto bg-gray-50/50 rounded-t-2xl">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-5 py-3.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === id
                  ? 'border-green-600 text-green-800 bg-white shadow-xs'
                  : 'border-transparent text-gray-500 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {/* SALES TAB */}
          {activeTab === 'sales' && (
            <div className="space-y-6">
              {/* Controls / View toggles */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-100">
                <div>
                  <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-green-600" />
                    Sales Distribution Analysis
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Interactive visualizations for monthly revenue and order value distribution
                  </p>
                </div>

                <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl border border-gray-200 w-fit">
                  <button
                    onClick={() => setSalesViewMode('monthly')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      salesViewMode === 'monthly'
                        ? 'bg-white text-green-800 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Monthly Revenue
                  </button>
                  <button
                    onClick={() => setSalesViewMode('histogram')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      salesViewMode === 'histogram'
                        ? 'bg-white text-green-800 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Order Value
                  </button>
                </div>
              </div>

              {orders.length === 0 ? (
                <EmptyState
                  icon={<BarChart2 className="w-8 h-8 text-green-600" />}
                  title="No Sales Data Yet"
                  subtitle="Revenue distribution will populate as soon as customers place orders."
                />
              ) : (
                <div className="space-y-6">
                  {/* Dynamic Visualizations Container */}
                  <div className="bg-[#fcfdfc] border-2 border-gray-800/80 rounded-2xl p-6 sm:p-8 shadow-xs">
                    {/* Centered Chart Title */}
                    <div className="text-center mb-6">
                      <h4 className="text-base sm:text-lg font-bold text-gray-900 tracking-tight">
                        {chartTitle}
                      </h4>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {salesViewMode === 'monthly' && 'Total revenue (₹) and order frequency per calendar month'}
                        {salesViewMode === 'histogram' && 'Proportion of customer orders distributed across price ranges (₹)'}
                      </p>
                    </div>

                    {/* View 1: Monthly Revenue (Bar Chart) */}
                    {salesViewMode === 'monthly' && (
                      <div className="w-full h-80">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={monthlyData}
                            margin={{ top: 10, right: 20, left: 15, bottom: 25 }}
                            barCategoryGap="15%"
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                            <XAxis
                              dataKey="xLabel"
                              axisLine={{ stroke: '#1f2937', strokeWidth: 1.5 }}
                              tickLine={{ stroke: '#1f2937', strokeWidth: 1.2 }}
                              tick={{ fontSize: 11, fill: '#1f2937', fontWeight: 600 }}
                              label={{
                                value: 'Month',
                                position: 'insideBottom',
                                offset: -15,
                                fill: '#111827',
                                fontSize: 12,
                                fontWeight: 700,
                              }}
                            />
                            <YAxis
                              axisLine={{ stroke: '#1f2937', strokeWidth: 1.5 }}
                              tickLine={{ stroke: '#1f2937', strokeWidth: 1.2 }}
                              tick={{ fontSize: 11, fill: '#1f2937', fontWeight: 600 }}
                              allowDecimals={false}
                              label={{
                                value: 'Revenue (₹)',
                                angle: -90,
                                position: 'insideLeft',
                                offset: -5,
                                fill: '#111827',
                                fontSize: 12,
                                fontWeight: 700,
                              }}
                            />
                            <Tooltip
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  const d = payload[0].payload;
                                  return (
                                    <div className="bg-gray-900 text-white rounded-xl px-4 py-3 shadow-lg text-xs space-y-1 border border-gray-700">
                                      <p className="font-bold text-green-300 text-sm border-b border-gray-700 pb-1">
                                        {d.xLabel}
                                      </p>
                                      <p className="flex justify-between gap-4 text-gray-200">
                                        <span>Orders:</span>
                                        <strong className="text-white font-mono">{d.frequency}</strong>
                                      </p>
                                      <p className="flex justify-between gap-4 text-gray-200">
                                        <span>Total Revenue:</span>
                                        <strong className="text-green-400 font-mono">₹{d.revenue.toLocaleString('en-IN')}</strong>
                                      </p>
                                    </div>
                                  );
                                }
                                return null;
                              }}
                            />
                            <Bar
                              dataKey="revenue"
                              fill="#86efac"
                              stroke="#1f2937"
                              strokeWidth={1.5}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {/* View 2: Order Value (Pie Chart) */}
                    {salesViewMode === 'histogram' && (
                      <div className="w-full h-80 flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Tooltip
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  const d = payload[0].payload;
                                  const totalOrdersCount = orders.length || 1;
                                  const percent = ((d.value / totalOrdersCount) * 100).toFixed(1);
                                  return (
                                    <div className="bg-gray-900 text-white rounded-xl px-4 py-3 shadow-lg text-xs space-y-1 border border-gray-700">
                                      <p className="font-bold text-green-300 text-sm border-b border-gray-700 pb-1">
                                        Range: {d.name}
                                      </p>
                                      <p className="flex justify-between gap-4 text-gray-200">
                                        <span>Orders Count:</span>
                                        <strong className="text-white font-mono">{d.value} ({percent}%)</strong>
                                      </p>
                                      <p className="flex justify-between gap-4 text-gray-200">
                                        <span>Total Revenue:</span>
                                        <strong className="text-green-400 font-mono">₹{d.revenue.toLocaleString('en-IN')}</strong>
                                      </p>
                                    </div>
                                  );
                                }
                                return null;
                              }}
                            />
                            <Legend
                              verticalAlign="bottom"
                              height={36}
                              iconType="circle"
                              formatter={(val) => <span className="text-xs text-gray-700 font-medium">{val}</span>}
                            />
                            <Pie
                              data={orderValuePieData}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="45%"
                              innerRadius={50}
                              outerRadius={95}
                              paddingAngle={3}
                              label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                              labelLine={{ stroke: '#6b7280', strokeWidth: 1 }}
                            >
                              {orderValuePieData.map((_entry, index) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={PIE_COLORS[index % PIE_COLORS.length]}
                                  stroke="#ffffff"
                                  strokeWidth={2}
                                />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  {/* Supporting Distribution Statistics */}
                  <div className="grid sm:grid-cols-2 gap-5 pt-2">
                    {/* Orders by status */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5">
                      <h4 className="font-bold text-gray-900 mb-3 text-sm flex items-center justify-between">
                        <span>Orders by Fulfillment Status</span>
                        <span className="text-xs font-normal text-gray-400">{orders.length} total</span>
                      </h4>
                      {statusData.length > 0 ? (
                        <div className="space-y-2.5">
                          {statusData.map((d, i) => (
                            <div key={d.name} className="flex items-center gap-3">
                              <div
                                className="w-3 h-3 rounded-md border border-gray-700"
                                style={{ background: COLORS[i % COLORS.length] }}
                              />
                              <span className="text-xs font-medium text-gray-700 flex-1">{d.name}</span>
                              <span className="font-mono font-bold text-gray-900 text-xs">{d.value}</span>
                              <span className="text-[11px] text-gray-400 w-12 text-right">
                                {orders.length > 0 ? Math.round((d.value / orders.length) * 100) : 0}%
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-400">No order data available.</p>
                      )}
                    </div>

                    {/* Payment methods */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5">
                      <h4 className="font-bold text-gray-900 mb-3 text-sm flex items-center justify-between">
                        <span>Payment Method Distribution</span>
                        <span className="text-xs font-normal text-gray-400">Transactions</span>
                      </h4>
                      {(() => {
                        const pm: Record<string, number> = {};
                        orders.forEach((o) => {
                          const m = (o.payment_method ?? 'Cash On Delivery').replace(/_/g, ' ');
                          pm[m] = (pm[m] ?? 0) + 1;
                        });
                        return Object.entries(pm).map(([name, count]) => (
                          <div key={name} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                            <span className="text-xs font-medium text-gray-700 capitalize">{name}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-gray-900 text-xs">{count}</span>
                              <span className="text-[11px] text-gray-400">
                                ({orders.length > 0 ? Math.round((count / orders.length) * 100) : 0}%)
                              </span>
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <div>
              <h3 className="font-bold text-gray-900 mb-4">Complete Order History</h3>
              {orders.length === 0 ? (
                <EmptyState icon={<ShoppingCart className="w-7 h-7" />} title="No Orders Yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-y border-gray-100">
                      <tr>
                        {['Order #', 'Customer', 'Items', 'Amount', 'Status', 'Date'].map((h) => (
                          <th key={h} className="text-left px-3.5 py-3 font-semibold text-xs uppercase text-gray-400">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {[...orders].reverse().map((o: Order) => (
                        <tr key={o.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="px-3.5 py-3 font-mono text-xs font-bold text-green-700">{o.order_number}</td>
                          <td className="px-3.5 py-3 font-medium text-gray-800">{o.delivery_name}</td>
                          <td className="px-3.5 py-3 text-gray-500 text-xs max-w-[180px] truncate">
                            {o.items?.map((i) => i.product_name).join(', ')}
                          </td>
                          <td className="px-3.5 py-3 font-bold text-green-700">{formatPrice(Number(o.total))}</td>
                          <td className="px-3.5 py-3">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${getStatusBadgeClass(o.status)}`}>
                              {getStatusLabel(o.status, lang)}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-gray-400 text-xs">{o.placed_at ? formatDate(o.placed_at) : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* PRODUCTS TAB */}
          {activeTab === 'products' && (
            <div>
              <h3 className="font-bold text-gray-900 mb-4">Product Performance</h3>
              {products.length === 0 ? (
                <EmptyState icon={<Package className="w-7 h-7" />} title="No Products Yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-y border-gray-100">
                      <tr>
                        {['Product', 'Category', 'Price', 'Stock', 'Status', 'Featured'].map((h) => (
                          <th key={h} className="text-left px-3.5 py-3 font-semibold text-xs uppercase text-gray-400">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {products.map((p: Product) => (
                        <tr key={p.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="px-3.5 py-3 font-medium text-gray-800 max-w-[160px] truncate">{p.name}</td>
                          <td className="px-3.5 py-3 text-gray-400 text-xs">{p.category?.name ?? '—'}</td>
                          <td className="px-3.5 py-3">
                            {p.price > 0 ? (
                              <span className="font-bold text-green-700">{formatPrice(p.price)}</span>
                            ) : (
                              <span className="text-xs text-gray-400">Contact</span>
                            )}
                          </td>
                          <td
                            className="px-3.5 py-3 font-bold text-sm"
                            style={{
                              color: p.stock === 0 ? '#dc2626' : p.stock < 50 ? '#d97706' : '#16a34a',
                            }}
                          >
                            {p.stock}
                          </td>
                          <td className="px-3.5 py-3">
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${
                                p.is_published
                                  ? 'bg-green-50 text-green-700 border-green-100'
                                  : 'bg-gray-100 text-gray-500 border-gray-200'
                              }`}
                            >
                              {p.is_published ? 'Live' : 'Draft'}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-xs">{p.is_featured ? '⭐ Yes' : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* CUSTOMERS TAB */}
          {activeTab === 'customers' && (
            <div>
              <h3 className="font-bold text-gray-900 mb-4">Customer Summary</h3>
              {uniqueCustomers === 0 ? (
                <EmptyState
                  icon={<Users className="w-7 h-7" />}
                  title="No Customers Yet"
                  subtitle="Customer data builds automatically from order history."
                />
              ) : (
                <div className="space-y-2.5">
                  {Array.from(new Map(orders.map((o) => [o.delivery_email, o])).values()).map((o: Order) => {
                    const cOrders = orders.filter((x) => x.delivery_email === o.delivery_email);
                    const spent = cOrders.reduce((s, x) => s + Number(x.total || 0), 0);
                    return (
                      <div key={o.delivery_email} className="flex items-center justify-between p-3.5 bg-gray-50/80 rounded-xl border border-gray-100">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-green-100 border border-green-200 rounded-full flex items-center justify-center font-bold text-green-800 text-sm">
                            {o.delivery_name?.[0]?.toUpperCase() ?? 'U'}
                          </div>
                          <div>
                            <p className="font-semibold text-sm text-gray-800">{o.delivery_name}</p>
                            <p className="text-xs text-gray-400">{o.delivery_email}</p>
                          </div>
                        </div>
                        <div className="text-right text-xs">
                          <p className="font-bold text-green-700">{formatPrice(spent)}</p>
                          <p className="text-gray-400">{cOrders.length} order{cOrders.length !== 1 ? 's' : ''}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* INVENTORY TAB */}
          {activeTab === 'inventory' && (
            <div>
              <h3 className="font-bold text-gray-900 mb-4">Inventory Status</h3>
              {products.length === 0 ? (
                <EmptyState icon={<Package className="w-7 h-7" />} title="No Products Yet" />
              ) : (
                <>
                  <div className="grid sm:grid-cols-3 gap-4 mb-5">
                    <div className="bg-green-50 rounded-xl p-4 text-center border border-green-100">
                      <p className="text-2xl font-bold text-green-700">{published}</p>
                      <p className="text-xs text-gray-500 mt-1">Published Live</p>
                    </div>
                    <div className="bg-amber-50 rounded-xl p-4 text-center border border-amber-100">
                      <p className="text-2xl font-bold text-amber-700">{lowStock.length}</p>
                      <p className="text-xs text-gray-500 mt-1">Low Stock Alerts</p>
                    </div>
                    <div className="bg-red-50 rounded-xl p-4 text-center border border-red-100">
                      <p className="text-2xl font-bold text-red-700">{oos.length}</p>
                      <p className="text-xs text-gray-500 mt-1">Out of Stock</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-y border-gray-100">
                        <tr>
                          {['Product', 'Stock', 'Alert Level'].map((h) => (
                            <th key={h} className="text-left px-3.5 py-3 font-semibold text-xs uppercase text-gray-400">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {[...products]
                          .sort((a, b) => a.stock - b.stock)
                          .map((p: Product) => (
                            <tr key={p.id} className="hover:bg-gray-50/60 transition-colors">
                              <td className="px-3.5 py-3 font-medium text-gray-800">{p.name}</td>
                              <td
                                className="px-3.5 py-3 font-bold"
                                style={{
                                  color: p.stock === 0 ? '#dc2626' : p.stock < 50 ? '#d97706' : '#16a34a',
                                }}
                              >
                                {p.stock} units
                              </td>
                              <td className="px-3.5 py-3">
                                <span
                                  className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${
                                    p.stock === 0
                                      ? 'bg-red-50 text-red-700 border-red-100'
                                      : p.stock < 50
                                      ? 'bg-amber-50 text-amber-700 border-amber-100'
                                      : 'bg-green-50 text-green-700 border-green-100'
                                  }`}
                                >
                                  {p.stock === 0 ? '⚠ Out of Stock' : p.stock < 50 ? '↓ Low Stock' : '✓ In Stock'}
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
