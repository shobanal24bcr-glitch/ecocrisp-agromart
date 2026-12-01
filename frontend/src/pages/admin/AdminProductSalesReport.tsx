import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  TrendingUp, TrendingDown, Users, Package,
  FileSpreadsheet, Printer, Search, Filter,
  ArrowUpDown, CheckCircle, AlertTriangle, XCircle, BarChart3,
  Calendar, Layers, ShoppingBag
} from 'lucide-react';
import { orderService } from '../../services';
import { Spinner, EmptyState, Card } from '../../components/ui';
import { formatPrice } from '../../utils';
import type {
  MonthlySalesReportSummary,
  MonthComparisonResult,
  ProductMonthlySalesRecord,
  ProductSalesTrend
} from '../../services';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

export default function AdminProductSalesReport() {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  // Primary filter state
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  // Comparison mode state
  const [isComparisonMode, setIsComparisonMode] = useState<boolean>(false);
  const [compareMonth, setCompareMonth] = useState<number>(currentMonth === 1 ? 12 : currentMonth - 1);
  const [compareYear, setCompareYear] = useState<number>(currentMonth === 1 ? currentYear - 1 : currentYear);

  // Table filters & sorting
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'units' | 'revenue' | 'buyers' | 'stock' | 'startingStock'>('units');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Chart toggle
  const [chartMetric, setChartMetric] = useState<'units' | 'revenue' | 'buyers'>('units');

  // 1. Fetch Primary Month Sales Report
  const { data: salesReport, isLoading: loadingReport } = useQuery<MonthlySalesReportSummary>({
    queryKey: ['admin-product-sales-report', selectedMonth, selectedYear],
    queryFn: () => orderService.getProductSalesReport(selectedMonth, selectedYear),
  });

  // 2. Fetch Comparison Data (when comparison mode enabled)
  const { data: comparisonData, isLoading: loadingComparison } = useQuery<MonthComparisonResult>({
    queryKey: ['admin-product-sales-comparison', selectedMonth, selectedYear, compareMonth, compareYear],
    queryFn: () => orderService.getProductSalesComparison(selectedMonth, selectedYear, compareMonth, compareYear),
    enabled: isComparisonMode,
  });

  // 3. Fetch 12-Month Annual Trends
  const { data: annualTrends = [], isLoading: loadingTrends } = useQuery<ProductSalesTrend[]>({
    queryKey: ['admin-product-sales-trends', selectedYear],
    queryFn: () => orderService.getProductSalesTrends(selectedYear),
  });

  const isLoading = loadingReport || (isComparisonMode && loadingComparison);

  // Categories extraction for filter dropdown
  const categories = React.useMemo(() => {
    if (!salesReport?.products) return [];
    const set = new Set<string>();
    salesReport.products.forEach((p) => {
      if (p.categoryName) set.add(p.categoryName);
    });
    return Array.from(set);
  }, [salesReport]);

  // Filtered & Sorted products list
  const processedProducts = React.useMemo(() => {
    if (!salesReport?.products) return [];

    let list = [...salesReport.products];

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.productName.toLowerCase().includes(q) ||
          p.productNameTa?.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
      );
    }

    // Category filter
    if (categoryFilter !== 'all') {
      list = list.filter((p) => p.categoryName === categoryFilter);
    }

    // Sorting
    list.sort((a, b) => {
      let valA = 0;
      let valB = 0;
      switch (sortBy) {
        case 'units':
          valA = a.unitsSold;
          valB = b.unitsSold;
          break;
        case 'revenue':
          valA = a.revenue;
          valB = b.revenue;
          break;
        case 'buyers':
          valA = a.uniqueBuyersCount;
          valB = b.uniqueBuyersCount;
          break;
        case 'stock':
          valA = a.currentStock;
          valB = b.currentStock;
          break;
        case 'startingStock':
          valA = a.startingStock;
          valB = b.startingStock;
          break;
      }
      return sortOrder === 'desc' ? valB - valA : valA - valB;
    });

    return list;
  }, [salesReport, searchQuery, categoryFilter, sortBy, sortOrder]);

  // Export to CSV
  const handleExportCSV = () => {
    if (!salesReport) return;

    const headers = [
      'Product Name',
      'Tamil Name',
      'Category',
      'Pack Size',
      'Unit Price (INR)',
      'Starting Stock (Opening)',
      'Units Sold in Month',
      'Unique Buyers Count',
      'Total Revenue (INR)',
      'Current Stock',
      'Stock Status',
      'Month Period',
    ];

    const rows = processedProducts.map((p) => [
      `"${p.productName.replace(/"/g, '""')}"`,
      `"${(p.productNameTa || '').replace(/"/g, '""')}"`,
      `"${p.categoryName}"`,
      `"${p.packSize}"`,
      p.price,
      p.startingStock,
      p.unitsSold,
      p.uniqueBuyersCount,
      p.revenue,
      p.currentStock,
      `"${p.stockStatus}"`,
      `"${salesReport.periodLabel}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ecocrisp_product_sales_${salesReport.periodLabel.toLowerCase().replace(/\s+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Top 5 Products for Bar Chart
  const top5ProductsData = React.useMemo(() => {
    if (!salesReport?.products) return [];
    return salesReport.products
      .filter((p) => p.unitsSold > 0)
      .slice(0, 7)
      .map((p) => ({
        name: p.productName.length > 16 ? p.productName.slice(0, 16) + '…' : p.productName,
        fullName: p.productName,
        unitsSold: p.unitsSold,
        revenue: p.revenue,
        buyers: p.uniqueBuyersCount,
      }));
  }, [salesReport]);

  const toggleSort = (field: 'units' | 'revenue' | 'buyers' | 'stock' | 'startingStock') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center text-green-800 shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Georgia, serif' }}>
                Product Sales Report
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Monthly sales quantity, unique buyers, revenue, and stock inventory tracking
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsComparisonMode(!isComparisonMode)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shadow-xs ${
              isComparisonMode
                ? 'bg-amber-600 text-white border-amber-600 ring-2 ring-amber-200'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            {isComparisonMode ? 'Exit Comparison' : 'Compare Months'}
          </button>

          <button
            onClick={handleExportCSV}
            disabled={!salesReport || processedProducts.length === 0}
            className="flex items-center gap-2 bg-green-700 text-white rounded-xl px-4 py-2 text-xs font-bold hover:bg-green-800 transition-colors shadow-xs disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export CSV
          </button>

          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-white text-gray-700 border border-gray-200 rounded-xl px-3.5 py-2 text-xs font-bold hover:bg-gray-50 transition-colors shadow-xs"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>

      {/* Month & Period Filter Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4.5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Main Month Picker */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-700 uppercase tracking-wide">
              <Calendar className="w-4 h-4 text-green-700" />
              <span>Target Period:</span>
            </div>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-sm font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500"
            >
              {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {/* Quick Presets */}
            <div className="hidden sm:flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
              <button
                onClick={() => {
                  setSelectedMonth(currentMonth);
                  setSelectedYear(currentYear);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  selectedMonth === currentMonth && selectedYear === currentYear
                    ? 'bg-white text-green-800 font-bold shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                This Month
              </button>
              <button
                onClick={() => {
                  const lastM = currentMonth === 1 ? 12 : currentMonth - 1;
                  const lastY = currentMonth === 1 ? currentYear - 1 : currentYear;
                  setSelectedMonth(lastM);
                  setSelectedYear(lastY);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  selectedMonth === (currentMonth === 1 ? 12 : currentMonth - 1)
                    ? 'bg-white text-green-800 font-bold shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Last Month
              </button>
            </div>
          </div>

          {/* Secondary Month Picker (If Comparison Mode) */}
          {isComparisonMode && (
            <div className="flex flex-wrap items-center gap-3 bg-amber-50/80 border border-amber-200/80 rounded-xl p-2 px-3">
              <span className="text-xs font-bold text-amber-900">Compare With:</span>
              <select
                value={compareMonth}
                onChange={(e) => setCompareMonth(Number(e.target.value))}
                className="bg-white border border-amber-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-gray-800 focus:outline-none"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={compareYear}
                onChange={(e) => setCompareYear(Number(e.target.value))}
                className="bg-white border border-amber-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-gray-800 focus:outline-none"
              >
                {[currentYear - 2, currentYear - 1, currentYear].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl border border-gray-100">
          <Spinner size="lg" />
          <p className="text-xs text-gray-400 font-medium mt-3">Calculating product sales and inventory records...</p>
        </div>
      ) : !salesReport ? (
        <EmptyState
          icon={<Package className="w-8 h-8 text-green-700" />}
          title="No Sales Report Found"
          subtitle="Try selecting a different month or year to view sales data."
        />
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Units Sold */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Total Products Sold</span>
                <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center text-green-700">
                  <ShoppingBag className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-gray-900">{salesReport.totalUnitsSold}</span>
                  <span className="text-xs font-medium text-gray-400">units</span>
                </div>
                {isComparisonMode && comparisonData && (
                  <div className="flex items-center gap-1 mt-1 text-xs font-semibold">
                    {comparisonData.delta.unitsGrowthPercent > 0 ? (
                      <span className="text-emerald-600 flex items-center gap-0.5 font-bold">
                        <TrendingUp className="w-3.5 h-3.5" />+{comparisonData.delta.unitsGrowthPercent}%
                      </span>
                    ) : comparisonData.delta.unitsGrowthPercent < 0 ? (
                      <span className="text-rose-600 flex items-center gap-0.5 font-bold">
                        <TrendingDown className="w-3.5 h-3.5" />{comparisonData.delta.unitsGrowthPercent}%
                      </span>
                    ) : (
                      <span className="text-gray-500 flex items-center gap-0.5">
                        0% (No change)
                      </span>
                    )}
                    <span className="text-gray-400 text-[11px] font-normal">vs {comparisonData.month2.periodLabel}</span>
                  </div>
                )}
                {!isComparisonMode && (
                  <p className="text-[11px] text-gray-400 mt-1">In {salesReport.periodLabel}</p>
                )}
              </div>
            </div>

            {/* KPI 2: Total Revenue */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Monthly Revenue</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-700">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-green-700">
                    {formatPrice(salesReport.totalRevenue)}
                  </span>
                </div>
                {isComparisonMode && comparisonData && (
                  <div className="flex items-center gap-1 mt-1 text-xs font-semibold">
                    {comparisonData.delta.revenueGrowthPercent > 0 ? (
                      <span className="text-emerald-600 flex items-center gap-0.5 font-bold">
                        <TrendingUp className="w-3.5 h-3.5" />+{comparisonData.delta.revenueGrowthPercent}%
                      </span>
                    ) : comparisonData.delta.revenueGrowthPercent < 0 ? (
                      <span className="text-rose-600 flex items-center gap-0.5 font-bold">
                        <TrendingDown className="w-3.5 h-3.5" />{comparisonData.delta.revenueGrowthPercent}%
                      </span>
                    ) : (
                      <span className="text-gray-500 flex items-center gap-0.5">
                        0% (No change)
                      </span>
                    )}
                    <span className="text-gray-400 text-[11px] font-normal">vs {comparisonData.month2.periodLabel}</span>
                  </div>
                )}
                {!isComparisonMode && (
                  <p className="text-[11px] text-gray-400 mt-1">From all product sales</p>
                )}
              </div>
            </div>

            {/* KPI 3: Unique Buyers */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Unique Buyers</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-700">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-gray-900">{salesReport.totalUniqueBuyers}</span>
                  <span className="text-xs font-medium text-gray-400">customers</span>
                </div>
                {isComparisonMode && comparisonData && (
                  <div className="flex items-center gap-1 mt-1 text-xs font-semibold">
                    {comparisonData.delta.buyersGrowthPercent > 0 ? (
                      <span className="text-emerald-600 flex items-center gap-0.5 font-bold">
                        <TrendingUp className="w-3.5 h-3.5" />+{comparisonData.delta.buyersGrowthPercent}%
                      </span>
                    ) : comparisonData.delta.buyersGrowthPercent < 0 ? (
                      <span className="text-rose-600 flex items-center gap-0.5 font-bold">
                        <TrendingDown className="w-3.5 h-3.5" />{comparisonData.delta.buyersGrowthPercent}%
                      </span>
                    ) : (
                      <span className="text-gray-500 flex items-center gap-0.5">
                        0% (No change)
                      </span>
                    )}
                    <span className="text-gray-400 text-[11px] font-normal">vs {comparisonData.month2.periodLabel}</span>
                  </div>
                )}
                {!isComparisonMode && (
                  <p className="text-[11px] text-gray-400 mt-1">Placed orders this month</p>
                )}
              </div>
            </div>

            {/* KPI 4: Active Catalog & Top Product */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Top Selling Item</span>
                <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-700">
                  <Package className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                {salesReport.products.length > 0 && salesReport.products[0].unitsSold > 0 ? (
                  <div>
                    <p className="text-sm font-bold text-gray-900 truncate" title={salesReport.products[0].productName}>
                      {salesReport.products[0].productName}
                    </p>
                    <p className="text-xs text-green-700 font-semibold mt-0.5">
                      {salesReport.products[0].unitsSold} units · {formatPrice(salesReport.products[0].revenue)}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-bold text-gray-500">No Sales in {salesReport.periodLabel}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{salesReport.productsCount} catalog items</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Chart Analytics Section */}
          <div className="grid lg:grid-cols-3 gap-6">
            {/* 12-Month Annual Trend Chart (2 columns) */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <div>
                  <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-green-700" />
                    Annual Monthly Sales & Revenue Trend ({selectedYear})
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">12-month performance overview across all products</p>
                </div>

                <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl w-fit">
                  <button
                    onClick={() => setChartMetric('units')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      chartMetric === 'units' ? 'bg-white text-green-800 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Units Sold
                  </button>
                  <button
                    onClick={() => setChartMetric('revenue')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      chartMetric === 'revenue' ? 'bg-white text-green-800 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Revenue (₹)
                  </button>
                  <button
                    onClick={() => setChartMetric('buyers')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      chartMetric === 'buyers' ? 'bg-white text-green-800 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Unique Buyers
                  </button>
                </div>
              </div>

              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMetric === 'units' ? (
                    <BarChart data={annualTrends} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="monthName" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any) => [`${val} units`, 'Products Sold']}
                        labelFormatter={(label) => `Month: ${label} ${selectedYear}`}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                      />
                      <Bar dataKey="unitsSold" fill="#15803d" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  ) : chartMetric === 'revenue' ? (
                    <LineChart data={annualTrends} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="monthName" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']}
                        labelFormatter={(label) => `Month: ${label} ${selectedYear}`}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                      />
                      <Line type="monotone" dataKey="revenue" stroke="#16a34a" strokeWidth={3} dot={{ r: 4, fill: '#16a34a' }} />
                    </LineChart>
                  ) : (
                    <BarChart data={annualTrends} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="monthName" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any) => [`${val} buyers`, 'Unique Customers']}
                        labelFormatter={(label) => `Month: ${label} ${selectedYear}`}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                      />
                      <Bar dataKey="uniqueBuyers" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Products in Selected Month (1 column) */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-base mb-1">Top Products in {salesReport.periodLabel}</h3>
                <p className="text-xs text-gray-500 mb-4">Volume breakdown for highest performing products</p>

                {top5ProductsData.length === 0 ? (
                  <div className="text-center py-12 text-xs text-gray-400">
                    No product sales recorded in {salesReport.periodLabel}
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {top5ProductsData.map((item, idx) => {
                      const maxUnits = top5ProductsData[0].unitsSold || 1;
                      const pct = Math.round((item.unitsSold / maxUnits) * 100);
                      return (
                        <div key={item.fullName} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-gray-800 truncate max-w-[150px]">{item.fullName}</span>
                            <span className="text-green-800 font-bold">{item.unitsSold} sold</span>
                          </div>
                          <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-green-600 h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] text-gray-400">
                            <span>{item.buyers} buyers</span>
                            <span>{formatPrice(item.revenue)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-gray-100 text-center">
                <span className="text-xs text-gray-500">
                  Showing top products for <strong>{salesReport.periodLabel}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Comparison Mode Summary Table */}
          {isComparisonMode && comparisonData && (
            <div className="bg-amber-50/60 rounded-2xl border border-amber-200/80 p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-amber-950 text-base flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-amber-700" />
                    Month-over-Month Comparison Analysis
                  </h3>
                  <p className="text-xs text-amber-800/80 mt-0.5">
                    Comparing <strong>{comparisonData.month1.periodLabel}</strong> against{' '}
                    <strong>{comparisonData.month2.periodLabel}</strong>
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto bg-white rounded-xl border border-amber-200">
                <table className="w-full text-xs">
                  <thead className="bg-amber-100/60 text-amber-950 font-bold uppercase tracking-wider border-b border-amber-200">
                    <tr>
                      <th className="text-left px-4 py-3">Product</th>
                      <th className="text-center px-3 py-3">{comparisonData.month1.periodLabel} (Units)</th>
                      <th className="text-center px-3 py-3">{comparisonData.month2.periodLabel} (Units)</th>
                      <th className="text-center px-3 py-3">Units Growth</th>
                      <th className="text-center px-3 py-3">{comparisonData.month1.periodLabel} (₹)</th>
                      <th className="text-center px-3 py-3">{comparisonData.month2.periodLabel} (₹)</th>
                      <th className="text-center px-3 py-3">Revenue Growth</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {comparisonData.productComparisons.slice(0, 10).map((comp) => (
                      <tr key={comp.productId} className="hover:bg-amber-50/40">
                        <td className="px-4 py-3 font-semibold text-gray-900">{comp.productName}</td>
                        <td className="px-3 py-3 text-center font-bold text-gray-800">{comp.m1Units}</td>
                        <td className="px-3 py-3 text-center text-gray-500">{comp.m2Units}</td>
                        <td className="px-3 py-3 text-center font-bold">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] ${
                              comp.unitsChangePercent > 0
                                ? 'bg-green-100 text-green-800'
                                : comp.unitsChangePercent < 0
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {comp.unitsChangePercent > 0 ? `+${comp.unitsChangePercent}%` : `${comp.unitsChangePercent}%`}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center font-bold text-green-700">{formatPrice(comp.m1Revenue)}</td>
                        <td className="px-3 py-3 text-center text-gray-500">{formatPrice(comp.m2Revenue)}</td>
                        <td className="px-3 py-3 text-center font-bold">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] ${
                              comp.revenueChangePercent > 0
                                ? 'bg-green-100 text-green-800'
                                : comp.revenueChangePercent < 0
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {comp.revenueChangePercent > 0
                              ? `+${comp.revenueChangePercent}%`
                              : `${comp.revenueChangePercent}%`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Detailed Product Sales & Stock Table */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            {/* Table Filter Controls */}
            <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50">
              <div>
                <h3 className="font-bold text-gray-900 text-base">
                  Product Sales & Stock Breakdown — {salesReport.periodLabel}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Showing {processedProducts.length} of {salesReport.productsCount} products
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search product name..."
                    className="pl-9 pr-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-green-500 w-48 sm:w-60 font-medium"
                  />
                </div>

                {/* Category Dropdown */}
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-gray-400" />
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-gray-700 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Table */}
            {processedProducts.length === 0 ? (
              <div className="py-16 text-center">
                <Package className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-gray-600">No products match your filter criteria</p>
                <p className="text-xs text-gray-400 mt-1">Try clearing search or changing the selected category.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-semibold text-xs uppercase tracking-wider">
                    <tr>
                      <th className="text-left px-5 py-3.5">Product & Details</th>
                      <th
                        onClick={() => toggleSort('startingStock')}
                        className="text-center px-4 py-3.5 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>Starting Stock</span>
                          <ArrowUpDown className="w-3 h-3 text-gray-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => toggleSort('units')}
                        className="text-center px-4 py-3.5 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1 text-green-800 font-bold">
                          <span>Units Sold</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </div>
                      </th>
                      <th
                        onClick={() => toggleSort('buyers')}
                        className="text-center px-4 py-3.5 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>Unique Buyers</span>
                          <ArrowUpDown className="w-3 h-3 text-gray-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => toggleSort('revenue')}
                        className="text-right px-5 py-3.5 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-end gap-1 text-green-800 font-bold">
                          <span>Revenue</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </div>
                      </th>
                      <th
                        onClick={() => toggleSort('stock')}
                        className="text-center px-4 py-3.5 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>Current Stock</span>
                          <ArrowUpDown className="w-3 h-3 text-gray-400" />
                        </div>
                      </th>
                      <th className="text-center px-4 py-3.5">Stock Status</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {processedProducts.map((product: ProductMonthlySalesRecord) => {
                      const turnoverPct =
                        product.startingStock > 0
                          ? Math.round((product.unitsSold / product.startingStock) * 100)
                          : 0;

                      return (
                        <tr key={product.productId} className="hover:bg-gray-50/70 transition-colors">
                          {/* Product Info */}
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <img
                                src={
                                  product.imageUrl ||
                                  'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=80&h=80&fit=crop'
                                }
                                alt={product.productName}
                                className="w-10 h-10 rounded-xl object-cover bg-gray-100 border border-gray-200 flex-shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-gray-900 text-sm truncate max-w-[200px]">
                                  {product.productName}
                                </p>
                                {product.productNameTa && (
                                  <p className="text-xs text-gray-400 font-tamil truncate max-w-[200px]">
                                    {product.productNameTa}
                                  </p>
                                )}
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[11px] font-medium bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md">
                                    {product.categoryName}
                                  </span>
                                  {product.packSize && (
                                    <span className="text-[11px] text-gray-400">{product.packSize}</span>
                                  )}
                                  <span className="text-[11px] font-semibold text-gray-700">
                                    {formatPrice(product.price)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Starting Stock (Opening Stock at Month Start) */}
                          <td className="px-4 py-3.5 text-center">
                            <span className="font-mono font-bold text-gray-800 text-sm">
                              {product.startingStock}
                            </span>
                            <p className="text-[10px] text-gray-400">opening units</p>
                          </td>

                          {/* Units Sold in Month */}
                          <td className="px-4 py-3.5 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span
                                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                                  product.unitsSold > 0
                                    ? 'bg-green-100 text-green-900 border border-green-200'
                                    : 'bg-gray-100 text-gray-500'
                                }`}
                              >
                                {product.unitsSold} units
                              </span>
                              {turnoverPct > 0 && (
                                <span className="text-[10px] text-green-700 font-semibold mt-0.5">
                                  {turnoverPct}% sold
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Unique Buyers Count */}
                          <td className="px-4 py-3.5 text-center">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-800 rounded-lg text-xs font-bold border border-blue-100">
                              <Users className="w-3 h-3 text-blue-600" />
                              <span>{product.uniqueBuyersCount}</span>
                            </div>
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              {product.orderCount} order{product.orderCount !== 1 ? 's' : ''}
                            </p>
                          </td>

                          {/* Total Revenue Generated in Month */}
                          <td className="px-5 py-3.5 text-right">
                            <span className="font-bold text-green-700 text-sm">
                              {formatPrice(product.revenue)}
                            </span>
                            <p className="text-[10px] text-gray-400 mt-0.5">in {salesReport.periodLabel}</p>
                          </td>

                          {/* Current Stock */}
                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`font-mono font-bold text-sm ${
                                product.currentStock === 0
                                  ? 'text-red-600'
                                  : product.currentStock < 20
                                  ? 'text-amber-600'
                                  : 'text-gray-800'
                              }`}
                            >
                              {product.currentStock}
                            </span>
                            <p className="text-[10px] text-gray-400">in warehouse</p>
                          </td>

                          {/* Stock Status Badge */}
                          <td className="px-4 py-3.5 text-center">
                            {product.stockStatus === 'In Stock' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-50 text-green-700 border border-green-200">
                                <CheckCircle className="w-3 h-3" /> In Stock
                              </span>
                            ) : product.stockStatus === 'Low Stock' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <AlertTriangle className="w-3 h-3" /> Low Stock
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                                <XCircle className="w-3 h-3" /> Out of Stock
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
