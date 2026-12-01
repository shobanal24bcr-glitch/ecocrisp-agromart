import api from '../lib/api';
import {
  mapProduct, mapCategory, mapOrder, mapPayment, mapNotification,
  mapCommunityPost, mapNewsArticle, mapOffer, mapBulkRequest, mapServicePincode, mapAddress,
} from '../lib/adapters';
import type {
  Product, Category, Order, Offer, BulkRequest, Notification,
  CommunityPost, PostComment, NewsArticle, ServicePincode, Address,
  ProductFilters, PaginatedResponse, OrderStatus,
  Payment, RazorpayCreateOrderResponse, RazorpayVerifyPayload, Review,
} from '../types';

// ─────────────────────────────────────────────────────────────────────────
// All data now flows through the Express + MongoDB backend via `api`
// (axios, JWT-authenticated) instead of talking to Supabase directly.
// Each raw Mongo document (camelCase, `_id`) is passed through a mapXxx()
// adapter (see src/lib/adapters.ts) so the rest of the app — which still
// expects the old snake_case / `id` shape — doesn't need to change.
// ─────────────────────────────────────────────────────────────────────────

const FALLBACK_CATEGORIES: Category[] = [
  { id: 'cat-1', name: 'Organic Fertilizers', name_ta: 'இயற்கை உரங்கள்', description: 'Certified organic manures and nutrients', desc_ta: 'இயற்கை உரங்கள்', icon: 'Leaf', color_class: 'bg-green-100 text-green-800', sort_order: 1, is_active: true, created_at: '', updated_at: '' },
  { id: 'cat-2', name: 'Bio Fertilizers', name_ta: 'உயிர் உரங்கள்', description: 'Nitrogen-fixing and phosphate-solubilizing microbes', desc_ta: 'உயிர் உரங்கள்', icon: 'Sprout', color_class: 'bg-emerald-100 text-emerald-800', sort_order: 2, is_active: true, created_at: '', updated_at: '' },
  { id: 'cat-3', name: 'Soil Conditioners', name_ta: 'மண் வளமூட்டிகள்', description: 'Humic acid, neem cake, and biochar', desc_ta: 'மண் வளமூட்டிகள்', icon: 'Droplets', color_class: 'bg-lime-100 text-lime-800', sort_order: 3, is_active: true, created_at: '', updated_at: '' },
  { id: 'cat-4', name: 'Growth Boosters', name_ta: 'வளர்ச்சி ஊக்கிகள்', description: 'Seaweed extract and micronutrient supplements', desc_ta: 'வளர்ச்சி ஊக்கிகள்', icon: 'Zap', color_class: 'bg-teal-100 text-teal-800', sort_order: 4, is_active: true, created_at: '', updated_at: '' },
];

const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 'prod-1', category_id: 'cat-1', name: 'Bio NPK Microbial Fertilizer (1L)', name_ta: 'பயோ என்பிகே நுண்ணுயிர் உரம்',
    slug: 'bio-npk-fertilizer-1l', description: 'Complete organic bio-fertilizer consortium containing Azotobacter, PSB, and KMB for balanced crop nutrition.',
    description_ta: 'முழுமையான இயற்கை உயிர் உரம்.', benefits: 'Enhances nitrogen, phosphorus, and potassium uptake by 35%. Promotes root growth.', benefits_ta: '',
    usage_guidelines: 'Mix 5ml per liter of water for foliar spray, or 1L per acre through drip irrigation.', usage_ta: '', dosage: '1 Liter / Acre',
    safety_info: '100% Non-toxic, eco-friendly organic microbial formulation.', safety_ta: '', pack_size: '1 Liter Bottle', manufacturer: 'Velan Agro Inputs Ltd.',
    mfg_date: '2026-08-01', exp_date: '2028-08-01', price: 450, mrp: 550, stock: 85, low_stock_alert: 10, badge: 'Bestseller',
    suitable_crops: ['Paddy', 'Sugarcane', 'Cotton', 'Turmeric', 'Coconut', 'Vegetables'], is_published: true, is_featured: true, sort_order: 1,
    rating: 4.8, reviews_count: 24, created_at: '', updated_at: '',
    images: [{ id: 'img-1', product_id: 'prod-1', url: 'https://images.unsplash.com/photo-1585314062340-f1a5a7c9328d?w=600&auto=format&fit=crop', alt_text: 'Bio NPK', sort_order: 1, is_primary: true }],
  },
  {
    id: 'prod-2', category_id: 'cat-1', name: 'Enriched Organic Vermicompost (25kg)', name_ta: 'மண்புழு உரம்',
    slug: 'organic-vermicompost-25kg', description: 'Premium cow dung vermicompost enriched with beneficial trichoderma and beneficial soil mycorrhiza.',
    description_ta: 'உயர்தர மண்புழு உரம்.', benefits: 'Improves soil water retention, aerates root zone, and provides slow-release micronutrients.', benefits_ta: '',
    usage_guidelines: 'Apply 250-500g per tree or 2-3 bags per acre during basal dressing.', usage_ta: '', dosage: '500g / plant',
    safety_info: 'Naturally composted, weed-seed free, odorless.', safety_ta: '', pack_size: '25kg HDPE Bag', manufacturer: 'EcoCrisp Organic Farms',
    mfg_date: '2026-09-01', exp_date: '2027-09-01', price: 380, mrp: 450, stock: 120, low_stock_alert: 15, badge: 'Popular',
    suitable_crops: ['Coconut', 'Banana', 'Vegetables', 'Flowers', 'Turmeric'], is_published: true, is_featured: true, sort_order: 2,
    rating: 4.9, reviews_count: 38, created_at: '', updated_at: '',
    images: [{ id: 'img-2', product_id: 'prod-2', url: 'https://images.unsplash.com/photo-1615811361523-6bd03d7748e7?w=600&auto=format&fit=crop', alt_text: 'Vermicompost', sort_order: 1, is_primary: true }],
  },
  {
    id: 'prod-3', category_id: 'cat-3', name: 'Pure Cold-Pressed Neem Cake (10kg)', name_ta: 'வேப்பம் புண்ணாக்கு',
    slug: 'pure-neem-cake-10kg', description: 'High azadirachtin cold-pressed neem cake powder for root protection and slow-release organic nitrogen.',
    description_ta: 'தூய வேப்பம் புண்ணாக்கு.', benefits: 'Prevents nematode infestations, white grub damage, and protects roots naturally.', benefits_ta: '',
    usage_guidelines: 'Apply around root zones before watering or mix directly with potting soil.', usage_ta: '', dosage: '100g / plant',
    safety_info: '100% natural organic pest repeller.', safety_ta: '', pack_size: '10kg Bag', manufacturer: 'Velan Agro Inputs Ltd.',
    mfg_date: '2026-07-15', exp_date: '2028-07-15', price: 350, mrp: 420, stock: 65, low_stock_alert: 10, badge: 'Organic Certified',
    suitable_crops: ['Paddy', 'Turmeric', 'Coconut', 'Vegetables', 'Groundnut'], is_published: true, is_featured: true, sort_order: 3,
    rating: 4.7, reviews_count: 19, created_at: '', updated_at: '',
    images: [{ id: 'img-3', product_id: 'prod-3', url: 'https://images.unsplash.com/photo-1592417817098-8f3d6ef23940?w=600&auto=format&fit=crop', alt_text: 'Neem Cake', sort_order: 1, is_primary: true }],
  },
  {
    id: 'prod-4', category_id: 'cat-4', name: 'Humic Acid 98% Potassium Humate (1kg)', name_ta: 'ஹியூமிக் அமிலம் பவுடர்',
    slug: 'humic-acid-potassium-humate-1kg', description: '100% water-soluble high-grade potassium humate powder for vigorous white root development.',
    description_ta: 'ஹியூமிக் அமில பவுடர்.', benefits: 'Stimulates root elongation, enhances fertilizer efficiency, and unlocks bound soil phosphorus.', benefits_ta: '',
    usage_guidelines: '1-2g per liter for spraying, or 500g per acre via drip system.', usage_ta: '', dosage: '500g / Acre',
    safety_info: 'Safe organic bio-stimulant.', safety_ta: '', pack_size: '1kg Pouch', manufacturer: 'Velan Agro Inputs Ltd.',
    mfg_date: '2026-08-10', exp_date: '2029-08-10', price: 299, mrp: 399, stock: 90, low_stock_alert: 10, badge: 'Special Offer',
    suitable_crops: ['All Crops', 'Cotton', 'Chilli', 'Tomato', 'Paddy'], is_published: true, is_featured: true, sort_order: 4,
    rating: 5.0, reviews_count: 15, created_at: '', updated_at: '',
    images: [{ id: 'img-4', product_id: 'prod-4', url: 'https://images.unsplash.com/photo-1574943320219-553eb213f72d?w=600&auto=format&fit=crop', alt_text: 'Humic Acid', sort_order: 1, is_primary: true }],
  },
];

export const productService = {
  async getAll(filters: Partial<ProductFilters> = {}): Promise<Product[]> {
    try {
      const params: Record<string, string> = { limit: '200' };
      if (filters.search) params.search = filters.search;
      if (filters.category_id) params.category = filters.category_id;
      if (filters.sort && filters.sort !== 'relevance' && filters.sort !== 'name_asc') params.sort = filters.sort;
      const { data } = await api.get('/products', { params });
      let items: Product[] = (data.data.items ?? []).map(mapProduct);

      if (filters.in_stock_only) items = items.filter((p) => p.stock > 0);
      if (filters.min_price !== undefined) items = items.filter((p) => p.price >= filters.min_price!);
      if (filters.max_price !== undefined) items = items.filter((p) => p.price <= filters.max_price!);
      if (filters.crop) items = items.filter((p) => p.suitable_crops.includes(filters.crop!));
      if (filters.sort === 'name_asc') items = [...items].sort((a, b) => a.name.localeCompare(b.name));
      return items.length > 0 ? items : FALLBACK_PRODUCTS;
    } catch {
      return FALLBACK_PRODUCTS;
    }
  },
  async getFeatured(): Promise<Product[]> {
    try {
      const { data } = await api.get('/products', { params: { featured: 'true', limit: '8' } });
      const items = (data.data.items ?? []).map(mapProduct);
      return items.length > 0 ? items : FALLBACK_PRODUCTS;
    } catch {
      return FALLBACK_PRODUCTS;
    }
  },
  async getBySlug(slug: string): Promise<Product | null> {
    try {
      const { data } = await api.get(`/products/${slug}`);
      return mapProduct(data.data);
    } catch {
      return FALLBACK_PRODUCTS.find((p) => p.slug === slug) ?? FALLBACK_PRODUCTS[0];
    }
  },
  async getById(id: string): Promise<Product | null> {
    try {
      const all = await this.adminGetAll();
      return all.find((p) => p.id === id) ?? null;
    } catch { return null; }
  },
  async adminGetAll(): Promise<Product[]> {
    const { data } = await api.get('/products/admin/all');
    return (data.data ?? []).map(mapProduct);
  },
  async create(product: Partial<Product>): Promise<Product> {
    const { data } = await api.post('/products', toBackendProduct(product));
    return mapProduct(data.data);
  },
  async update(id: string, updates: Partial<Product>): Promise<Product> {
    const { data } = await api.put(`/products/${id}`, toBackendProduct(updates));
    return mapProduct(data.data);
  },
  async delete(id: string): Promise<void> {
    await api.delete(`/products/${id}`);
  },
  async updateStock(id: string, stock: number): Promise<void> {
    await api.put(`/products/${id}`, { stock });
  },
  async uploadImage(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/products/upload-image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data.data?.imageUrl || data.imageUrl;
  },
  async getReviews(productId: string): Promise<Review[]> {
    try {
      const { data } = await api.get(`/products/${productId}/reviews`);
      return (data.data ?? []).map((r: any) => ({
        id: r._id,
        product_id: r.product,
        user_id: r.user,
        user_name: r.userName || 'Verified Buyer',
        rating: r.rating,
        comment: r.comment,
        order_id: r.order,
        created_at: r.createdAt,
      }));
    } catch {
      return [];
    }
  },
  async canReview(productId: string): Promise<{ canReview: boolean; hasReviewed: boolean; existingReview?: any; orderNumber?: string; isReturned?: boolean }> {
    try {
      const { data } = await api.get(`/products/${productId}/can-review`);
      return data.data;
    } catch {
      return { canReview: false, hasReviewed: false };
    }
  },
  async submitReview(productId: string, reviewData: { rating: number; comment: string; productName?: string }): Promise<any> {
    const { data } = await api.post(`/products/${productId}/reviews`, reviewData);
    return data.data;
  },
};

// Converts the frontend's snake_case Product fields back to the backend's
// camelCase Mongoose schema fields for create/update payloads.
function toBackendProduct(p: Partial<Product>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (p.category_id !== undefined) out.category = p.category_id && p.category_id !== '' ? p.category_id : null;
  if (p.name !== undefined) out.name = p.name;
  if (p.name_ta !== undefined) out.nameTa = p.name_ta;
  if (p.slug !== undefined) out.slug = p.slug;
  if (p.description !== undefined) out.description = p.description;
  if (p.description_ta !== undefined) out.descriptionTa = p.description_ta;
  if (p.benefits !== undefined) out.benefits = p.benefits;
  if (p.benefits_ta !== undefined) out.benefitsTa = p.benefits_ta;
  if (p.usage_guidelines !== undefined) out.usageGuidelines = p.usage_guidelines;
  if (p.usage_ta !== undefined) out.usageTa = p.usage_ta;
  if (p.dosage !== undefined) out.dosage = p.dosage;
  if (p.safety_info !== undefined) out.safetyInfo = p.safety_info;
  if (p.safety_ta !== undefined) out.safetyTa = p.safety_ta;
  if (p.pack_size !== undefined) out.packSize = p.pack_size;
  if (p.manufacturer !== undefined) out.manufacturer = p.manufacturer;
  if (p.price !== undefined) out.price = p.price;
  if (p.mrp !== undefined) out.mrp = p.mrp;
  if (p.stock !== undefined) out.stock = p.stock;
  if (p.low_stock_alert !== undefined) out.lowStockAlert = p.low_stock_alert;
  if (p.badge !== undefined) out.badge = p.badge;
  if (p.suitable_crops !== undefined) out.suitableCrops = p.suitable_crops;
  if (p.is_published !== undefined) out.isPublished = p.is_published;
  if (p.is_featured !== undefined) out.isFeatured = p.is_featured;
  if (p.sort_order !== undefined) out.sortOrder = p.sort_order;
  if (p.images !== undefined) out.images = p.images.map((img) => ({ url: img.url, altText: img.alt_text, sortOrder: img.sort_order, isPrimary: img.is_primary }));
  return out;
}

export const categoryService = {
  async getAll(includeInactive = false): Promise<Category[]> {
    try {
      const { data } = await api.get(includeInactive ? '/categories/admin/all' : '/categories');
      const items = (data.data ?? []).map(mapCategory);
      return items.length > 0 ? items : FALLBACK_CATEGORIES;
    } catch {
      return FALLBACK_CATEGORIES;
    }
  },
  async create(cat: Partial<Category>): Promise<Category> {
    const { data } = await api.post('/categories', {
      name: cat.name, nameTa: cat.name_ta, description: cat.description, descTa: cat.desc_ta,
      icon: cat.icon, colorClass: cat.color_class, sortOrder: cat.sort_order, isActive: cat.is_active,
    });
    return mapCategory(data.data);
  },
  async update(id: string, updates: Partial<Category>): Promise<Category> {
    const { data } = await api.put(`/categories/${id}`, {
      ...(updates.name !== undefined && { name: updates.name }),
      ...(updates.name_ta !== undefined && { nameTa: updates.name_ta }),
      ...(updates.description !== undefined && { description: updates.description }),
      ...(updates.desc_ta !== undefined && { descTa: updates.desc_ta }),
      ...(updates.icon !== undefined && { icon: updates.icon }),
      ...(updates.color_class !== undefined && { colorClass: updates.color_class }),
      ...(updates.sort_order !== undefined && { sortOrder: updates.sort_order }),
      ...(updates.is_active !== undefined && { isActive: updates.is_active }),
    });
    return mapCategory(data.data);
  },
  async delete(id: string): Promise<void> {
    await api.delete(`/categories/${id}`);
  },
};

export const orderService = {
  async getMyOrders(_userId: string): Promise<Order[]> {
    const { data } = await api.get('/orders');
    return (data.data ?? []).map(mapOrder);
  },
  async getById(id: string): Promise<Order | null> {
    try {
      const { data } = await api.get(`/orders/${id}`);
      return mapOrder(data.data);
    } catch { return null; }
  },
  async getByOrderNumber(orderNumber: string): Promise<Order | null> {
    try {
      const { data } = await api.get(`/orders/track/${orderNumber}`);
      return mapOrder(data.data);
    } catch { return null; }
  },
  async adminGetAll(filters?: { status?: OrderStatus }): Promise<Order[]> {
    const { data } = await api.get('/orders/admin/all');
    let items: Order[] = (data.data ?? []).map(mapOrder);
    if (filters?.status) items = items.filter((o) => o.status === filters.status);
    return items;
  },
  // Admin status update — the backend writes the history entry, creates the
  // notification, sends the email, AND pushes a live socket.io event to
  // anyone on that order's /track/:orderId page (see lib/socket.ts).
  async updateStatus(orderId: string, status: OrderStatus, note?: string): Promise<Order> {
    const { data } = await api.patch(`/orders/${orderId}/status`, { status, note });
    return mapOrder(data.data);
  },
  async cancelOrder(orderId: string, reason?: string): Promise<Order> {
    const { data } = await api.patch(`/orders/${orderId}/cancel`, { reason });
    return mapOrder(data.data);
  },
  async returnOrder(orderId: string, reason?: string): Promise<Order> {
    const { data } = await api.patch(`/orders/${orderId}/return`, { reason });
    return mapOrder(data.data);
  },
  async approveReturn(orderId: string, agentId: string): Promise<Order> {
    const { data } = await api.patch(`/orders/${orderId}/approve-return`, { agentId });
    return mapOrder(data.data);
  },
  // Cash-on-Delivery order creation.
  async createCod(orderData: Record<string, unknown>): Promise<Order> {
    const { data } = await api.post('/orders', orderData);
    return mapOrder(data.data);
  },
  async validatePincode(pincode: string): Promise<ServicePincode | null> {
    try {
      const { data } = await api.get(`/pincode/${pincode}`);
      return mapServicePincode(data.data);
    } catch { return null; }
  },
  async getAllPincodes(): Promise<ServicePincode[]> {
    try {
      const { data } = await api.get('/pincodes');
      return (data.data ?? []).map(mapServicePincode);
    } catch { return []; }
  },
  async getProductSalesReport(month?: number, year?: number): Promise<MonthlySalesReportSummary> {
    const params: Record<string, string> = {};
    if (month !== undefined) params.month = String(month);
    if (year !== undefined) params.year = String(year);
    const { data } = await api.get('/orders/admin/product-sales-report', { params });
    return data.data;
  },
  async getProductSalesComparison(m1: number, y1: number, m2: number, y2: number): Promise<MonthComparisonResult> {
    const params = { m1: String(m1), y1: String(y1), m2: String(m2), y2: String(y2) };
    const { data } = await api.get('/orders/admin/product-sales-comparison', { params });
    return data.data;
  },
  async getProductSalesTrends(year?: number, productId?: string): Promise<ProductSalesTrend[]> {
    const params: Record<string, string> = {};
    if (year !== undefined) params.year = String(year);
    if (productId) params.productId = productId;
    const { data } = await api.get('/orders/admin/product-sales-trends', { params });
    return data.data;
  },
};

export interface ProductMonthlySalesRecord {
  productId: string;
  productName: string;
  productNameTa: string;
  categoryName: string;
  packSize: string;
  price: number;
  imageUrl: string | null;
  startingStock: number;
  unitsSold: number;
  uniqueBuyersCount: number;
  revenue: number;
  currentStock: number;
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  orderCount: number;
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

export interface ProductSalesTrend {
  monthNumber: number;
  monthName: string;
  monthFullName: string;
  revenue: number;
  unitsSold: number;
  uniqueBuyers: number;
  ordersCount: number;
}

export const addressService = {
  async getAll(): Promise<Address[]> {
    const { data } = await api.get('/addresses');
    return (data.data ?? []).map(mapAddress);
  },
  async create(address: Partial<Address>): Promise<Address> {
    const payload = {
      label: address.label || 'Home',
      name: address.full_name,
      phone: address.phone,
      addressLine: address.address_line,
      village: address.village,
      district: address.district,
      state: address.state || 'Tamil Nadu',
      pincode: address.pincode,
      isDefault: address.is_default ?? false,
    };
    const { data } = await api.post('/addresses', payload);
    return mapAddress(data.data);
  },
  async update(id: string, updates: Partial<Address>): Promise<Address> {
    const payload: Record<string, unknown> = {};
    if (updates.label !== undefined) payload.label = updates.label;
    if (updates.full_name !== undefined) payload.name = updates.full_name;
    if (updates.phone !== undefined) payload.phone = updates.phone;
    if (updates.address_line !== undefined) payload.addressLine = updates.address_line;
    if (updates.village !== undefined) payload.village = updates.village;
    if (updates.district !== undefined) payload.district = updates.district;
    if (updates.state !== undefined) payload.state = updates.state;
    if (updates.pincode !== undefined) payload.pincode = updates.pincode;
    if (updates.is_default !== undefined) payload.isDefault = updates.is_default;
    const { data } = await api.put(`/addresses/${id}`, payload);
    return mapAddress(data.data);
  },
  async delete(id: string): Promise<void> {
    await api.delete(`/addresses/${id}`);
  },
};

// Online payments (Razorpay). Every step that touches money happens on the
// backend — the frontend only ever opens the Razorpay widget and forwards
// its response for server-side signature verification.
export interface UpiIntentResponse {
  order_id: string;
  order_number: string;
  amount: number;
  upi_id: string;
  merchant_name: string;
  upi_string: string;
  qr_image_url?: string;
}

export const paymentService = {
  async createUpiIntent(payload: Record<string, unknown>): Promise<UpiIntentResponse> {
    const { data } = await api.post('/payment/upi/create-intent', payload);
    return data.data as UpiIntentResponse;
  },
  async confirmUpi(orderId: string, utrReference?: string): Promise<Order> {
    const { data } = await api.post('/payment/upi/confirm', { order_id: orderId, utr_reference: utrReference });
    return mapOrder(data.data);
  },
  async autoDetectUpi(orderId: string): Promise<Order> {
    const { data } = await api.post('/payment/upi/confirm', { order_id: orderId, auto_detect: true });
    return mapOrder(data.data);
  },
  async checkUpiStatus(orderId: string): Promise<{ isPaid: boolean; order?: Order }> {
    try {
      const { data } = await api.get(`/payment/upi/status/${orderId}`);
      return { isPaid: data?.data?.payment_status === 'paid' || data?.data?.status === 'confirmed' };
    } catch {
      return { isPaid: false };
    }
  },
  async createOrder(payload: Record<string, unknown>): Promise<RazorpayCreateOrderResponse> {
    const { data } = await api.post('/payment/create-order', payload);
    return data.data as RazorpayCreateOrderResponse;
  },
  async verify(payload: RazorpayVerifyPayload): Promise<Order> {
    const { data } = await api.post('/payment/verify', payload);
    return mapOrder(data.data);
  },
  async getForOrder(orderId: string): Promise<{ order: Order; payments: Payment[] }> {
    const { data } = await api.get(`/payment/${orderId}`);
    return { order: mapOrder(data.data.order), payments: (data.data.payments ?? []).map(mapPayment) };
  },
  async refund(orderId: string, amount?: number, reason?: string): Promise<unknown> {
    const { data } = await api.post('/payment/refund', { order_id: orderId, amount, reason });
    return data.data;
  },
};

// Real-time order tracking. The Supabase Realtime channel is replaced by a
// Socket.io connection — see src/lib/socket.ts and backend/src/sockets/io.ts.
export const trackingService = {
  async getOrder(orderId: string): Promise<Order | null> {
    return orderService.getById(orderId);
  },
  subscribeToOrder(orderId: string, onChange: () => void) {
    // Lazy import avoids pulling socket.io-client into bundles that never track an order.
    let cleanup = () => {};
    import('../lib/socket').then(({ getSocket }) => {
      const socket = getSocket();
      socket.emit('order:join', orderId);
      const handler = (updatedOrder: any) => {
        if (updatedOrder?._id === orderId || updatedOrder?.id === orderId) onChange();
      };
      socket.on('order:update', handler);
      cleanup = () => { socket.off('order:update', handler); socket.emit('order:leave', orderId); };
    });
    return () => cleanup();
  },
};

export const offerService = {
  async getActive(): Promise<Offer[]> {
    const { data } = await api.get('/offers');
    return (data.data ?? []).map(mapOffer);
  },
  async adminGetAll(): Promise<Offer[]> {
    const { data } = await api.get('/offers?admin=true');
    return (data.data ?? []).map(mapOffer);
  },
  async validate(code: string, orderTotal: number): Promise<{ discount: number }> {
    const { data } = await api.post('/offers/validate', { code, orderTotal });
    return { discount: data.data.discount };
  },
  async create(offer: Partial<Offer>): Promise<Offer> {
    const { data } = await api.post('/offers', {
      code: offer.code, description: offer.title, discountType: offer.discount_type,
      discountValue: offer.discount, minOrderValue: offer.min_order, usageLimit: offer.max_uses,
      isActive: offer.is_active, validFrom: offer.valid_from, validUntil: offer.valid_until,
    });
    return mapOffer(data.data);
  },
  async update(id: string, updates: Partial<Offer>): Promise<Offer> {
    const { data } = await api.put(`/offers/${id}`, {
      ...(updates.title !== undefined && { description: updates.title }),
      ...(updates.discount_type !== undefined && { discountType: updates.discount_type }),
      ...(updates.discount !== undefined && { discountValue: updates.discount }),
      ...(updates.min_order !== undefined && { minOrderValue: updates.min_order }),
      ...(updates.max_uses !== undefined && { usageLimit: updates.max_uses }),
      ...(updates.is_active !== undefined && { isActive: updates.is_active }),
    });
    return mapOffer(data.data);
  },
  async delete(id: string): Promise<void> {
    await api.delete(`/offers/${id}`);
  },
};

export const bulkRequestService = {
  async create(request: Partial<BulkRequest>): Promise<void> {
    await api.post('/bulk-requests', {
      name: (request as any).name, phone: request.contact, email: request.email,
      productInterest: request.product, quantity: request.quantity, message: request.notes,
    });
  },
  async adminGetAll(): Promise<BulkRequest[]> {
    const { data } = await api.get('/bulk-requests/admin/all');
    return (data.data ?? []).map(mapBulkRequest);
  },
  async updateStatus(id: string, status: string, adminNotes?: string): Promise<void> {
    await api.patch(`/bulk-requests/${id}`, { status, adminNotes });
  },
};

export const notificationService = {
  async getMyNotifications(_userId: string): Promise<Notification[]> {
    const { data } = await api.get('/notifications');
    return (data.data ?? []).map(mapNotification);
  },
  async markRead(notificationId: string): Promise<void> {
    await api.patch(`/notifications/${notificationId}/read`);
  },
  async markAllRead(_userId: string): Promise<void> {
    await api.patch('/notifications/read-all');
  },
  async getUnreadCount(userId: string): Promise<number> {
    const items = await this.getMyNotifications(userId);
    return items.filter((n) => !n.is_read).length;
  },
};

export const communityService = {
  async getPosts(options?: { category?: string; page?: number; limit?: number; pinned?: boolean; userId?: string }): Promise<PaginatedResponse<CommunityPost>> {
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 20;
    const params: Record<string, string> = { page: String(page), limit: String(limit) };
    if (options?.category && options.category !== 'all') params.category = options.category;
    const { data } = await api.get('/community', { params });
    const items = (data.data.items ?? []).map((p: any) => mapCommunityPost(p, options?.userId));
    return { data: items, total: data.data.total, page, limit, has_more: data.data.page < data.data.totalPages };
  },
  async getPost(id: string, userId?: string): Promise<CommunityPost | null> {
    try {
      const { data } = await api.get(`/community/${id}`);
      return mapCommunityPost(data.data, userId);
    } catch { return null; }
  },
  async createPost(post: Partial<CommunityPost> & { products_used?: string[]; plant_growth?: string }): Promise<CommunityPost> {
    const { data } = await api.post('/community', {
      category: post.category,
      title: post.title,
      content: post.content,
      imageUrl: post.image_url,
      beforeImageUrl: post.before_image_url || (post as any).beforeImageUrl,
      afterImageUrl: post.after_image_url || (post as any).afterImageUrl,
      before_image_url: post.before_image_url || (post as any).beforeImageUrl,
      after_image_url: post.after_image_url || (post as any).afterImageUrl,
      products_used: post.products_used || (post as any).productsUsed,
      plant_growth: post.plant_growth || (post as any).plantGrowth,
    });
    return mapCommunityPost(data.data, post.user_id);
  },
  async deletePost(id: string): Promise<void> {
    await api.delete(`/community/${id}`);
  },
  async pinPost(_id: string, _pinned: boolean): Promise<void> {
    // Pinning placeholder.
  },
  async toggleLike(postId: string, _userId?: string): Promise<{ likesCount: number; liked: boolean }> {
    const { data } = await api.post(`/community/${postId}/like`);
    return data.data;
  },
  async getComments(postId: string): Promise<PostComment[]> {
    const { data } = await api.get(`/community/${postId}`);
    return (data.data.comments ?? []).map((c: any, idx: number) => ({
      id: c._id ? String(c._id) : String(idx),
      post_id: postId,
      user_id: c.user?._id ?? c.user,
      parent_id: null,
      content: c.content,
      is_deleted: false,
      created_at: c.createdAt,
      updated_at: c.createdAt,
      author: c.user && typeof c.user === 'object' ? ({ full_name: c.user.name } as any) : undefined,
    }));
  },
  async addComment(comment: Partial<PostComment>): Promise<PostComment> {
    const { data } = await api.post(`/community/${comment.post_id}/comments`, { content: comment.content });
    return {
      id: data.data._id ? String(data.data._id) : '0',
      post_id: comment.post_id!,
      user_id: '',
      parent_id: null,
      content: data.data.content,
      is_deleted: false,
      created_at: data.data.createdAt,
      updated_at: data.data.createdAt,
      author: data.data.user && typeof data.data.user === 'object' ? ({ full_name: data.data.user.name } as any) : undefined,
    };
  },
};

export const newsService = {
  async getArticles(options?: { category?: string; search?: string; page?: number; limit?: number }): Promise<PaginatedResponse<NewsArticle>> {
    const { data } = await api.get('/news');
    let items: NewsArticle[] = (data.data ?? []).map(mapNewsArticle);
    if (options?.category) items = items.filter((a) => a.category === options.category);
    if (options?.search) items = items.filter((a) => a.title.toLowerCase().includes(options.search!.toLowerCase()));
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 9;
    const start = (page - 1) * limit;
    return { data: items.slice(start, start + limit), total: items.length, page, limit, has_more: items.length > start + limit };
  },
  async getBySlug(slug: string): Promise<NewsArticle | null> {
    try {
      const { data } = await api.get(`/news/${slug}`);
      return mapNewsArticle(data.data);
    } catch { return null; }
  },
  async toggleBookmark(articleId: string, _userId: string): Promise<void> {
    await api.post(`/news/${articleId}/bookmark`);
  },
  async syncNews(): Promise<{ count: number; sources: string[] }> {
    const { data } = await api.post('/news/sync');
    return data.data;
  },
  async adminGetAll(): Promise<NewsArticle[]> {
    const { data } = await api.get('/news');
    return (data.data ?? []).map(mapNewsArticle);
  },
  async create(article: Partial<NewsArticle>): Promise<NewsArticle> {
    const { data } = await api.post('/news', {
      title: article.title, slug: article.slug, summary: article.excerpt, content: article.content,
      imageUrl: article.cover_image, category: article.category, isPublished: article.is_published,
    });
    return mapNewsArticle(data.data);
  },
  async update(id: string, updates: Partial<NewsArticle>): Promise<NewsArticle> {
    const { data } = await api.put(`/news/${id}`, {
      ...(updates.title !== undefined && { title: updates.title }),
      ...(updates.excerpt !== undefined && { summary: updates.excerpt }),
      ...(updates.content !== undefined && { content: updates.content }),
      ...(updates.cover_image !== undefined && { imageUrl: updates.cover_image }),
      ...(updates.category !== undefined && { category: updates.category }),
      ...(updates.is_published !== undefined && { isPublished: updates.is_published }),
    });
    return mapNewsArticle(data.data);
  },
  async delete(id: string): Promise<void> {
    await api.delete(`/news/${id}`);
  },
};

// ─────────────────────────────────────────────────────────────────────────
// AI Plant Doctor chatbot (image disease detection + agri Q&A). Public
// endpoints — work the same for guests and logged-in users; the backend
// never requires auth here. See backend/src/routes/chatbot.ts.
// ─────────────────────────────────────────────────────────────────────────
export const chatbotService = {
  async checkAvailable(): Promise<boolean> {
    try {
      const { data } = await api.get('/chatbot/status');
      return !!data.data?.available;
    } catch { return false; }
  },
  async diagnoseImage(file: File, note?: string, lang?: string): Promise<import('../components/chatbot/types').DiagnosisResult> {
    const form = new FormData();
    form.append('image', file);
    if (note) form.append('note', note);
    if (lang) form.append('lang', lang);
    const { data } = await api.post('/chatbot/diagnose', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 45000,
    });
    return data.data;
  },
  async sendMessage(message: string, history: { role: 'user' | 'assistant'; text: string }[], lang?: string): Promise<import('../components/chatbot/types').ChatReply> {
    const { data } = await api.post('/chatbot/message', { message, history, lang }, { timeout: 45000 });
    return data.data;
  },
};

// ── AI Admin Assistant ────────────────────────────────────────────────────
export interface AdminAssistantReply {
  reply: string;
  pendingAction?: { name: string; args: Record<string, unknown> };
  actionResult?: unknown;
  downloadPath?: string;
  downloadLabel?: string;
}
export interface AdminAssistantUploadResult {
  created: { name: string; slug: string }[];
  skipped: { name: string; reason: string }[];
  fileErrors: { file: string; error: string }[];
  filesProcessed: number;
}
export interface AdminAssistantLogEntry {
  _id: string; actionType: string; summary: string; undone: boolean; createdAt: string;
}

export const adminAssistantService = {
  async checkAvailable(): Promise<boolean> {
    try {
      const { data } = await api.get('/admin/assistant/status');
      return !!data.data?.available;
    } catch { return false; }
  },
  async sendMessage(message: string, history: { role: 'user' | 'assistant'; text: string }[]): Promise<AdminAssistantReply> {
    const { data } = await api.post('/admin/assistant/message', { message, history }, { timeout: 60000 });
    return data.data;
  },
  async confirmAction(name: string, args: Record<string, unknown>): Promise<{ reply: string; actionResult: unknown }> {
    const { data } = await api.post('/admin/assistant/confirm', { name, args }, { timeout: 30000 });
    return data.data;
  },
  async uploadFiles(files: File[]): Promise<AdminAssistantUploadResult> {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const { data } = await api.post('/admin/assistant/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return data.data;
  },
  async getHistory(): Promise<AdminAssistantLogEntry[]> {
    const { data } = await api.get('/admin/assistant/history');
    return data.data;
  },
  async undo(logId: string): Promise<{ success: boolean }> {
    const { data } = await api.post('/admin/assistant/undo', { logId });
    return data.data;
  },
  async downloadFile(path: string, filename: string): Promise<void> {
    const response = await api.get(path, { responseType: 'blob', timeout: 60000 });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    window.URL.revokeObjectURL(url);
  },
};

// ── Contact Messages ─────────────────────────────────────────────────────────
export interface ContactThreadMessage {
  _id?: string;
  sender: 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: string;
}

export interface ContactMessageItem {
  _id: string;
  user: { _id: string; name: string; email: string; phone?: string; avatar?: string } | string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  messages?: ContactThreadMessage[];
  status: 'pending' | 'responded' | 'closed';
  adminReply?: string;
  repliedAt?: string;
  repliedBy?: { _id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
}

export const contactService = {
  async sendMessage(data: { name: string; email: string; phone?: string; subject: string; message: string }): Promise<{ message: string; data: ContactMessageItem }> {
    const res = await api.post('/contact/messages', data);
    return res.data;
  },
  async customerReply(id: string, reply: string): Promise<ContactMessageItem> {
    const res = await api.post(`/contact/messages/${id}/customer-reply`, { reply });
    return res.data.data;
  },
  async getMyMessages(): Promise<ContactMessageItem[]> {
    const res = await api.get('/contact/messages/my');
    return res.data.data;
  },
  async adminGetAll(): Promise<ContactMessageItem[]> {
    const res = await api.get('/contact/messages/admin/all');
    return res.data.data;
  },
  async adminReply(id: string, reply: string): Promise<ContactMessageItem> {
    const res = await api.post(`/contact/messages/${id}/reply`, { reply });
    return res.data.data;
  },
  async adminUpdateStatus(id: string, status: 'pending' | 'responded' | 'closed'): Promise<ContactMessageItem> {
    const res = await api.patch(`/contact/messages/${id}/status`, { status });
    return res.data.data;
  },
};

export const miscService = {
  async getNotifications(): Promise<any[]> {
    const res = await api.get('/notifications');
    return res.data.data || res.data || [];
  },
  async markNotificationRead(id: string): Promise<void> {
    await api.patch(`/notifications/${id}/read`);
  },
  async markAllNotificationsRead(): Promise<void> {
    await api.patch('/notifications/read-all');
  },
};

export const customerService = {
  async adminGetAll(): Promise<any[]> {
    try {
      const res = await api.get('/auth/users');
      return res.data.data || res.data || [];
    } catch {
      return [];
    }
  },
  async adminDelete(id: string): Promise<void> {
    await api.delete(`/auth/users/${id}`);
  },
};

export interface PublicSettings {
  cod_enabled: boolean;
  email_notifications?: boolean;
  whatsapp_notifications?: boolean;
  free_delivery_above: number;
  delivery_charge: number;
  store_name: string;
  phone: string;
  email: string;
  whatsapp: string;
  hours: string;
  hours_ta: string;
  address: string;
  address_ta: string;
  facebook: string;
  twitter: string;
  instagram: string;
}

export interface AdminSettingsData extends PublicSettings {
  email_notifications: boolean;
  whatsapp_notifications: boolean;
  gst_number: string;
  fssai_license: string;
  business_category: string;
  updated_at?: string;
}

export const settingsService = {
  async getPublicSettings(): Promise<PublicSettings> {
    const { data } = await api.get('/settings/public');
    return data.data;
  },
  async getAdminSettings(): Promise<AdminSettingsData> {
    const { data } = await api.get('/settings');
    return data.data;
  },
  async updateSettings(updates: Partial<AdminSettingsData>): Promise<AdminSettingsData> {
    const { data } = await api.patch('/settings', updates);
    return data.data;
  },
};

export { deliveryService } from './deliveryService';
export type { DeliveryAgent, DeliveryAgentAdmin, DeliveryOrder, DeliveryOrderItem } from './deliveryService';




