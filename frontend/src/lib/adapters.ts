import type {
  Product, Category, ProductImage, Order, OrderItem, OrderStatusHistory,
  Notification, CommunityPost, NewsArticle, Offer, BulkRequest, ServicePincode, Payment, Address,
} from '../types';

const idOf = (v: any): string => (v && typeof v === 'object' ? v._id : v) ?? '';

export function mapAddress(raw: any): Address {
  return {
    id: raw._id ? raw._id.toString() : raw.id,
    user_id: idOf(raw.user),
    label: raw.label || 'Home',
    full_name: raw.name || raw.full_name || '',
    phone: raw.phone || '',
    address_line: raw.addressLine || raw.address_line || '',
    village: raw.village || '',
    district: raw.district || '',
    state: raw.state || 'Tamil Nadu',
    pincode: raw.pincode || '',
    is_default: Boolean(raw.isDefault || raw.is_default),
    created_at: raw.createdAt || new Date().toISOString(),
  };
}

export function mapCategory(raw: any): Category {
  return {
    id: raw._id, name: raw.name, name_ta: raw.nameTa ?? '', description: raw.description ?? '',
    desc_ta: raw.descTa ?? '', icon: raw.icon ?? 'Leaf', color_class: raw.colorClass ?? '',
    sort_order: raw.sortOrder ?? 0, is_active: raw.isActive ?? true,
    created_at: raw.createdAt, updated_at: raw.updatedAt,
  };
}

export function mapProductImage(img: any, productId: string, index: number): ProductImage {
  return {
    id: String(index), product_id: productId, url: img.url, alt_text: img.altText ?? '',
    sort_order: img.sortOrder ?? 0, is_primary: img.isPrimary ?? false,
  };
}

export function mapProduct(raw: any): Product {
  return {
    id: raw._id, category_id: idOf(raw.category) || null,
    name: raw.name, name_ta: raw.nameTa ?? '', slug: raw.slug,
    description: raw.description ?? '', description_ta: raw.descriptionTa ?? '',
    benefits: raw.benefits ?? '', benefits_ta: raw.benefitsTa ?? '',
    usage_guidelines: raw.usageGuidelines ?? '', usage_ta: raw.usageTa ?? '', dosage: raw.dosage ?? '',
    safety_info: raw.safetyInfo ?? '', safety_ta: raw.safetyTa ?? '',
    pack_size: raw.packSize ?? '', manufacturer: raw.manufacturer ?? '',
    mfg_date: raw.mfgDate ?? null, exp_date: raw.expDate ?? null,
    price: raw.price ?? 0, mrp: raw.mrp ?? 0, stock: raw.stock ?? 0,
    low_stock_alert: raw.lowStockAlert ?? 50, badge: raw.badge ?? '',
    suitable_crops: raw.suitableCrops ?? [], is_published: raw.isPublished ?? false,
    is_featured: raw.isFeatured ?? false, sort_order: raw.sortOrder ?? 0,
    rating: raw.rating ?? 0, reviews_count: raw.reviewsCount ?? 0,
    created_at: raw.createdAt, updated_at: raw.updatedAt,
    category: raw.category && typeof raw.category === 'object' ? mapCategory(raw.category) : undefined,
    images: (raw.images ?? []).map((img: any, i: number) => mapProductImage(img, raw._id, i)),
  };
}

export function mapOrder(raw: any): Order {
  const items: OrderItem[] = (raw.items ?? []).map((i: any, idx: number) => ({
    id: String(idx), order_id: raw._id, product_id: idOf(i.product) || null,
    product_name: i.productName, product_image: i.productImage ?? '', pack_size: i.packSize ?? '',
    quantity: i.quantity, unit_price: i.unitPrice, total_price: i.totalPrice,
  }));
  const statusHistory: OrderStatusHistory[] = (raw.statusHistory ?? []).map((h: any, idx: number) => ({
    id: String(idx), order_id: raw._id, status: h.status, note: h.note ?? null,
    updated_by: idOf(h.updatedBy) || null, created_at: h.createdAt,
  }));
  const findStatusDate = (status: string) => statusHistory.find((h) => h.status === status)?.created_at ?? null;

  return {
    id: raw._id, order_number: raw.orderNumber, user_id: idOf(raw.user),
    status: raw.status, payment_method: raw.paymentMethod, payment_status: raw.paymentStatus,
    payment_ref: null,
    razorpay_order_id: raw.razorpayOrderId ?? null, razorpay_payment_id: raw.razorpayPaymentId ?? null,
    payment_signature: raw.paymentSignature ?? null, transaction_amount: raw.transactionAmount ?? null,
    currency: raw.currency ?? 'INR', paid_at: raw.paidAt ?? null,
    refund_status: raw.refundStatus ?? 'none', refund_amount: raw.refundAmount ?? null,
    payment_failure_reason: raw.paymentFailureReason ?? null,
    delivery_name: raw.deliveryName, delivery_phone: raw.deliveryPhone, delivery_email: raw.deliveryEmail,
    delivery_address: raw.deliveryAddress, delivery_village: raw.deliveryVillage ?? '',
    delivery_district: raw.deliveryDistrict, delivery_state: raw.deliveryState, delivery_pincode: raw.deliveryPincode,
    subtotal: raw.subtotal, discount: raw.discount ?? 0, delivery_charge: raw.deliveryCharge ?? 0, total: raw.total,
    promo_code: raw.promoCode ?? null, tracking_id: raw.trackingId ?? null,
    estimated_delivery: raw.estimatedDelivery ?? null, notes: raw.notes ?? null,
    placed_at: raw.createdAt, confirmed_at: findStatusDate('confirmed'), packed_at: findStatusDate('packed'),
    shipped_at: findStatusDate('shipped'), out_for_delivery_at: findStatusDate('out_for_delivery'),
    delivered_at: findStatusDate('delivered'), cancelled_at: findStatusDate('cancelled'),
    delivery_otp: raw.deliveryOtp ?? null,
    assigned_agent: idOf(raw.assignedAgent) || null,
    assigned_agent_name: raw.assignedAgentName ?? null,
    assigned_agent_phone: raw.assignedAgentPhone ?? null,
    return_status: raw.returnStatus ?? 'none',
    return_reason: raw.returnReason ?? null,
    return_otp: raw.returnOtp ?? null,
    return_requested_at: raw.returnRequestedAt ?? null,
    return_approved_at: raw.returnApprovedAt ?? null,
    return_picked_up_at: raw.returnPickedUpAt ?? null,
    pickup_agent: idOf(raw.pickupAgent) || null,
    pickup_agent_name: raw.pickupAgentName ?? null,
    pickup_agent_phone: raw.pickupAgentPhone ?? null,
    created_at: raw.createdAt, updated_at: raw.updatedAt,
    items, status_history: statusHistory,
    profile: raw.user && typeof raw.user === 'object' ? ({ full_name: raw.user.name } as any) : undefined,
  };
}

export function mapPayment(raw: any): Payment {
  return {
    id: raw._id, order_id: idOf(raw.order),
    razorpay_order_id: raw.razorpayOrderId, razorpay_payment_id: raw.razorpayPaymentId ?? null,
    razorpay_signature: raw.razorpaySignature ?? null, amount: raw.amount, currency: raw.currency ?? 'INR',
    method: raw.method ?? null, status: raw.status, failure_reason: raw.failureReason ?? null,
    created_at: raw.createdAt, updated_at: raw.updatedAt,
  };
}

export function mapNotification(raw: any): Notification {
  return {
    id: raw._id, user_id: idOf(raw.user), type: raw.type, title: raw.title,
    message: raw.message, link: raw.link ?? null, is_read: raw.isRead ?? false, created_at: raw.createdAt,
  };
}

export function mapCommunityPost(raw: any, currentUserId?: string): CommunityPost {
  const author = raw.user && typeof raw.user === 'object' ? raw.user : null;
  const likes: any[] = Array.isArray(raw.likes) ? raw.likes : [];
  const liked_by_user = Boolean(
    currentUserId &&
    likes.some((id: any) => {
      const stringId = typeof id === 'object' && id !== null ? (id._id ? id._id.toString() : id.toString()) : String(id);
      return stringId === currentUserId;
    })
  );
  return {
    id: raw._id ? raw._id.toString() : (raw.id ?? ''),
    user_id: idOf(raw.user),
    category: raw.category ?? 'general',
    title: raw.title ?? '',
    content: raw.content ?? '',
    image_url: raw.beforeImageUrl || raw.imageUrl || raw.image_url || null,
    before_image_url: raw.beforeImageUrl || raw.imageUrl || raw.image_url || null,
    after_image_url: raw.afterImageUrl || null,
    products_used: raw.productsUsed || raw.products_used || [],
    plant_growth: raw.plantGrowth || raw.plant_growth || '',
    likes_count: likes.length,
    comments_count: (raw.comments ?? []).length,
    is_pinned: Boolean(raw.isPinned || raw.is_pinned),
    is_deleted: false,
    created_at: raw.createdAt || new Date().toISOString(),
    updated_at: raw.updatedAt || new Date().toISOString(),
    author: author ? ({ id: author._id ? author._id.toString() : '', full_name: author.name } as any) : (raw.author ? raw.author : undefined),
    liked_by_user,
  };
}

function sanitizeNewsText(text?: string): string {
  if (!text) return '';
  return text
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/<[a-z0-9_\-\s="'#.:;/?&]+(\.\.\.)?$/gi, '')
    .replace(/<[^>]*$/g, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function mapNewsArticle(raw: any): NewsArticle {
  const cleanExcerpt = sanitizeNewsText(raw.summary || '');
  return {
    id: raw._id, author_id: null, category: raw.category, title: sanitizeNewsText(raw.title), slug: raw.slug,
    excerpt: cleanExcerpt, content: raw.content || '', cover_image: raw.imageUrl ?? null,
    source: raw.source || 'Agri News Bureau', source_url: raw.sourceUrl || raw.source_url || null,
    is_published: raw.isPublished ?? false, is_pinned: false, views_count: 0,
    published_at: raw.createdAt, created_at: raw.createdAt, updated_at: raw.updatedAt,
  };
}

export function mapOffer(raw: any): Offer {
  const prodId = raw.product ? idOf(raw.product) : null;
  const pct = raw.percentage ?? raw.discountValue ?? raw.discount ?? 0;
  return {
    id: raw._id, title: raw.title || raw.reason || raw.description || raw.code, code: raw.code, discount_type: raw.discountType || 'percentage',
    discount: pct, percentage: pct, min_order: raw.minOrderValue ?? 0, max_uses: raw.usageLimit ?? null,
    used_count: raw.usedCount ?? 0, is_active: raw.isActive ?? true,
    product: prodId,
    product_id: prodId,
    product_name: raw.productName ?? null,
    productName: raw.productName ?? null,
    reason: raw.reason ?? null,
    valid_from: raw.validFrom, valid_until: raw.validUntil, created_at: raw.createdAt,
    is_expired: Boolean(raw.isExpired || (raw.validUntil && new Date(raw.validUntil) <= new Date())),
    is_expiring_soon: Boolean(raw.isExpiringSoon),
    status_label: raw.statusLabel,
    time_remaining_ms: raw.timeRemainingMs,
  };
}

export function mapBulkRequest(raw: any): BulkRequest {
  return {
    id: raw._id, user_id: idOf(raw.user) || null, name: raw.name, product: raw.productInterest ?? '',
    quantity: raw.quantity ?? '', contact: raw.phone, email: raw.email ?? null,
    order_amount: raw.orderAmount ?? 0, delivery_district: raw.deliveryDistrict ?? '',
    notes: raw.message ?? null, status: raw.status, admin_notes: null,
    created_at: raw.createdAt, updated_at: raw.updatedAt,
  };
}

export function mapServicePincode(raw: any): ServicePincode {
  return {
    pincode: raw.pincode, area_name: raw.areaName ?? '', district: raw.district ?? '',
    is_serviceable: raw.isServiceable ?? true, delivery_days: raw.deliveryDays ?? 3,
  };
}
