import mongoose from 'mongoose';
import { Order } from '../models/Order';
import { Product } from '../models/Product';

export interface ProductMonthlySalesRecord {
  productId: string;
  productName: string;
  productNameTa: string;
  categoryName: string;
  packSize: string;
  price: number;
  imageUrl: string | null;
  startingStock: number;       // Opening stock at the beginning of the month
  unitsSold: number;           // Quantity sold in this month
  uniqueBuyersCount: number;   // Distinct customers who bought this product in this month
  revenue: number;             // Total revenue generated in this month
  currentStock: number;        // Live stock available now
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  orderCount: number;          // Number of distinct orders containing this item
}

export interface MonthlySalesReportSummary {
  periodLabel: string;
  month: number;
  year: number;
  totalRevenue: number;
  totalUnitsSold: number;
  totalUniqueBuyers: number;
  totalOrders: number;
  productsCount: number;
  products: ProductMonthlySalesRecord[];
}

export interface MonthComparisonResult {
  month1: MonthlySalesReportSummary;
  month2: MonthlySalesReportSummary;
  delta: {
    revenueGrowthPercent: number;
    unitsGrowthPercent: number;
    buyersGrowthPercent: number;
    ordersGrowthPercent: number;
  };
  productComparisons: {
    productId: string;
    productName: string;
    categoryName: string;
    m1Units: number;
    m2Units: number;
    unitsChangePercent: number;
    m1Revenue: number;
    m2Revenue: number;
    revenueChangePercent: number;
    m1Buyers: number;
    m2Buyers: number;
    buyersChangePercent: number;
    currentStock: number;
  }[];
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Generates the full product sales report for a specified month and year.
 */
export async function getProductSalesReport(
  monthParam?: string | number,
  yearParam?: string | number
): Promise<MonthlySalesReportSummary> {
  const now = new Date();
  const selectedYear = yearParam ? Number(yearParam) : now.getFullYear();
  const selectedMonth = monthParam !== undefined ? Number(monthParam) : (now.getMonth() + 1); // 1-indexed

  const monthIdx = selectedMonth - 1; // 0-indexed
  const startDate = new Date(selectedYear, monthIdx, 1, 0, 0, 0, 0);
  const endDate = new Date(selectedYear, monthIdx + 1, 0, 23, 59, 59, 999);
  const periodLabel = `${MONTH_NAMES[monthIdx]} ${selectedYear}`;

  // 1. Fetch all products
  const allProducts = await Product.find()
    .populate('category', 'name')
    .lean();

  // 2. Fetch all non-cancelled orders created within the specified month
  const monthOrders = await Order.find({
    createdAt: { $gte: startDate, $lte: endDate },
    status: { $ne: 'cancelled' },
  }).lean();

  // 3. Fetch all non-cancelled orders created AFTER the start of the specified month up to today
  // to calculate the Opening/Starting stock accurately:
  // Starting Stock = Current Stock + Total sales from startDate till now
  const subsequentOrders = await Order.find({
    createdAt: { $gte: startDate },
    status: { $ne: 'cancelled' },
  }).lean();

  const subsequentSalesByProduct = new Map<string, number>();
  for (const order of subsequentOrders) {
    for (const item of order.items) {
      const pId = String(item.product);
      const qty = Number(item.quantity) || 0;
      subsequentSalesByProduct.set(pId, (subsequentSalesByProduct.get(pId) || 0) + qty);
    }
  }

  // 4. Aggregate monthly order item metrics
  interface ProductStats {
    unitsSold: number;
    revenue: number;
    buyersSet: Set<string>;
    ordersSet: Set<string>;
  }
  const statsMap = new Map<string, ProductStats>();

  const overallUniqueBuyers = new Set<string>();

  for (const order of monthOrders) {
    const buyerIdentifier = String(order.user || order.deliveryEmail || order.deliveryPhone || order._id);
    overallUniqueBuyers.add(buyerIdentifier);

    for (const item of order.items) {
      const pId = String(item.product);
      let stat = statsMap.get(pId);
      if (!stat) {
        stat = {
          unitsSold: 0,
          revenue: 0,
          buyersSet: new Set<string>(),
          ordersSet: new Set<string>(),
        };
        statsMap.set(pId, stat);
      }

      const qty = Number(item.quantity) || 0;
      const itemRev = Number(item.totalPrice) || (qty * (Number(item.unitPrice) || 0));

      stat.unitsSold += qty;
      stat.revenue += itemRev;
      stat.buyersSet.add(buyerIdentifier);
      stat.ordersSet.add(String(order._id));
    }
  }

  // 5. Build detailed product sales list
  let totalRevenue = 0;
  let totalUnitsSold = 0;

  const productRecords: ProductMonthlySalesRecord[] = allProducts.map((p: any) => {
    const pId = String(p._id);
    const stat = statsMap.get(pId);
    const unitsSold = stat ? stat.unitsSold : 0;
    const revenue = stat ? stat.revenue : 0;
    const uniqueBuyersCount = stat ? stat.buyersSet.size : 0;
    const orderCount = stat ? stat.ordersSet.size : 0;

    const currentStock = Number(p.stock) || 0;
    const salesSinceMonthStart = subsequentSalesByProduct.get(pId) || 0;
    // Starting stock = current stock + all sales that happened since month start
    const startingStock = currentStock + salesSinceMonthStart;

    totalRevenue += revenue;
    totalUnitsSold += unitsSold;

    const primaryImg = p.images?.find((img: any) => img.isPrimary)?.url || p.images?.[0]?.url || null;
    const lowAlert = Number(p.lowStockAlert) || 10;
    const stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' =
      currentStock === 0 ? 'Out of Stock' : currentStock <= lowAlert ? 'Low Stock' : 'In Stock';

    return {
      productId: pId,
      productName: p.name,
      productNameTa: p.nameTa || '',
      categoryName: p.category?.name || 'General',
      packSize: p.packSize || '',
      price: Number(p.price) || 0,
      imageUrl: primaryImg,
      startingStock,
      unitsSold,
      uniqueBuyersCount,
      revenue,
      currentStock,
      stockStatus,
      orderCount,
    };
  });

  // Sort products by unitsSold descending by default
  productRecords.sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue);

  return {
    periodLabel,
    month: selectedMonth,
    year: selectedYear,
    totalRevenue,
    totalUnitsSold,
    totalUniqueBuyers: overallUniqueBuyers.size,
    totalOrders: monthOrders.length,
    productsCount: allProducts.length,
    products: productRecords,
  };
}

/**
 * Compares two months side-by-side.
 */
export async function getProductSalesComparison(
  m1: number,
  y1: number,
  m2: number,
  y2: number
): Promise<MonthComparisonResult> {
  const [report1, report2] = await Promise.all([
    getProductSalesReport(m1, y1),
    getProductSalesReport(m2, y2),
  ]);

  const calcGrowth = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Number((((curr - prev) / prev) * 100).toFixed(1));
  };

  const delta = {
    revenueGrowthPercent: calcGrowth(report1.totalRevenue, report2.totalRevenue),
    unitsGrowthPercent: calcGrowth(report1.totalUnitsSold, report2.totalUnitsSold),
    buyersGrowthPercent: calcGrowth(report1.totalUniqueBuyers, report2.totalUniqueBuyers),
    ordersGrowthPercent: calcGrowth(report1.totalOrders, report2.totalOrders),
  };

  const p2Map = new Map<string, ProductMonthlySalesRecord>();
  for (const p of report2.products) {
    p2Map.set(p.productId, p);
  }

  const productComparisons = report1.products.map((p1) => {
    const p2 = p2Map.get(p1.productId);
    const m2Units = p2 ? p2.unitsSold : 0;
    const m2Rev = p2 ? p2.revenue : 0;
    const m2Buyers = p2 ? p2.uniqueBuyersCount : 0;

    return {
      productId: p1.productId,
      productName: p1.productName,
      categoryName: p1.categoryName,
      m1Units: p1.unitsSold,
      m2Units,
      unitsChangePercent: calcGrowth(p1.unitsSold, m2Units),
      m1Revenue: p1.revenue,
      m2Revenue: m2Rev,
      revenueChangePercent: calcGrowth(p1.revenue, m2Rev),
      m1Buyers: p1.uniqueBuyersCount,
      m2Buyers,
      buyersChangePercent: calcGrowth(p1.uniqueBuyersCount, m2Buyers),
      currentStock: p1.currentStock,
    };
  });

  return {
    month1: report1,
    month2: report2,
    delta,
    productComparisons,
  };
}

/**
 * Returns 12-month annual product sales trend data for charts.
 */
export async function getAnnualMonthlyProductTrends(yearParam?: number, productId?: string) {
  const year = yearParam || new Date().getFullYear();
  const startDate = new Date(year, 0, 1, 0, 0, 0, 0);
  const endDate = new Date(year, 11, 31, 23, 59, 59, 999);

  const orders = await Order.find({
    createdAt: { $gte: startDate, $lte: endDate },
    status: { $ne: 'cancelled' },
  }).lean();

  const monthlyTotals = Array.from({ length: 12 }, (_, idx) => ({
    monthNumber: idx + 1,
    monthName: MONTH_NAMES[idx].slice(0, 3),
    monthFullName: MONTH_NAMES[idx],
    revenue: 0,
    unitsSold: 0,
    uniqueBuyers: new Set<string>(),
    ordersCount: 0,
  }));

  for (const o of orders) {
    const orderDate = new Date(o.createdAt);
    const mIdx = orderDate.getMonth();
    if (mIdx < 0 || mIdx > 11) continue;

    const buyerId = String(o.user || o.deliveryEmail || o.deliveryPhone || o._id);
    let matchedInOrder = false;

    for (const item of o.items) {
      if (productId && String(item.product) !== String(productId)) continue;

      const qty = Number(item.quantity) || 0;
      const rev = Number(item.totalPrice) || (qty * (Number(item.unitPrice) || 0));

      monthlyTotals[mIdx].revenue += rev;
      monthlyTotals[mIdx].unitsSold += qty;
      monthlyTotals[mIdx].uniqueBuyers.add(buyerId);
      matchedInOrder = true;
    }

    if (matchedInOrder) {
      monthlyTotals[mIdx].ordersCount += 1;
    }
  }

  return monthlyTotals.map((m) => ({
    monthNumber: m.monthNumber,
    monthName: m.monthName,
    monthFullName: m.monthFullName,
    revenue: m.revenue,
    unitsSold: m.unitsSold,
    uniqueBuyers: m.uniqueBuyers.size,
    ordersCount: m.ordersCount,
  }));
}
