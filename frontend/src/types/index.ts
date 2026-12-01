export type Lang = 'en' | 'ta';
export type UserRole = 'customer' | 'admin' | 'manager' | 'delivery_agent';

export interface Profile {
  id: string; role: UserRole; full_name: string; phone: string | null;
  avatar_url: string | null; language: Lang;
  notify_email: boolean; notify_whatsapp: boolean; notify_promo: boolean;
  tier?: 'normal' | string;
  userType?: string;
  tierDiscountPercent?: number;
  orderCount?: number;
  totalSpent?: number;
  nextTierOrdersNeeded?: number;
  created_at: string; updated_at: string;
}

export interface Category {
  id: string; name: string; name_ta: string; description: string; desc_ta: string;
  icon: string; color_class: string; sort_order: number; is_active: boolean;
  created_at: string; updated_at: string;
}

export interface ProductImage {
  id: string; product_id: string; url: string; alt_text: string;
  sort_order: number; is_primary: boolean;
}

export interface Product {
  id: string; category_id: string | null; name: string; name_ta: string; slug: string;
  description: string; description_ta: string; benefits: string; benefits_ta: string;
  usage_guidelines: string; usage_ta: string; dosage: string;
  safety_info: string; safety_ta: string; pack_size: string; manufacturer: string;
  mfg_date: string | null; exp_date: string | null;
  price: number; mrp: number; stock: number; low_stock_alert: number; badge: string;
  suitable_crops: string[]; is_published: boolean; is_featured: boolean; sort_order: number;
  rating?: number; reviews_count?: number;
  created_at: string; updated_at: string;
  category?: Category; images?: ProductImage[];
}

export interface Review {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  rating: number;
  comment: string;
  order_id?: string;
  created_at: string;
}

export interface Address {
  id: string; user_id: string; label: string; full_name: string; phone: string;
  address_line: string; village: string; district: string; state: string;
  pincode: string; is_default: boolean; created_at: string;
}

export type OrderStatus = 'placed' | 'confirmed' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'return_requested' | 'return_approved' | 'returned' | 'refunded';
export type PaymentMethod = 'upi' | 'cod' | 'debit_card' | 'credit_card' | 'net_banking' | 'wallet' | 'razorpay' | 'online';
export type PaymentStatus = 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'refunded';
export type RefundStatus = 'none' | 'requested' | 'processing' | 'refunded' | 'failed';

export interface Payment {
  id: string; order_id: string;
  razorpay_order_id: string; razorpay_payment_id: string | null; razorpay_signature: string | null;
  amount: number; currency: string; method: string | null; status: PaymentStatus;
  failure_reason: string | null; created_at: string; updated_at: string;
}

export interface OrderItem {
  id: string; order_id: string; product_id: string | null;
  product_name: string; product_image: string; pack_size: string;
  quantity: number; unit_price: number; total_price: number;
}

export interface OrderStatusHistory {
  id: string; order_id: string; status: OrderStatus; note: string | null;
  updated_by: string | null; created_at: string;
}

export interface Order {
  id: string; order_number: string; user_id: string; status: OrderStatus;
  payment_method: PaymentMethod; payment_status: PaymentStatus; payment_ref: string | null;
  razorpay_order_id?: string | null; razorpay_payment_id?: string | null; payment_signature?: string | null;
  transaction_amount?: number | null; currency?: string; paid_at?: string | null;
  refund_status?: RefundStatus; refund_amount?: number | null; payment_failure_reason?: string | null;
  delivery_name: string; delivery_phone: string; delivery_email: string;
  delivery_address: string; delivery_village: string; delivery_district: string;
  delivery_state: string; delivery_pincode: string;
  subtotal: number; discount: number; delivery_charge: number; total: number;
  promo_code: string | null; tracking_id: string | null; estimated_delivery: string | null;
  notes: string | null; placed_at: string; confirmed_at: string | null;
  packed_at: string | null; shipped_at: string | null; out_for_delivery_at: string | null;
  delivered_at: string | null; cancelled_at: string | null;
  delivery_otp?: string | null;
  assigned_agent?: string | null;
  assigned_agent_name?: string | null;
  assigned_agent_phone?: string | null;
  return_status?: 'none' | 'requested' | 'approved' | 'pickup_assigned' | 'completed' | 'rejected' | null;
  return_reason?: string | null;
  return_otp?: string | null;
  return_requested_at?: string | null;
  return_approved_at?: string | null;
  return_picked_up_at?: string | null;
  pickup_agent?: string | null;
  pickup_agent_name?: string | null;
  pickup_agent_phone?: string | null;
  created_at: string; updated_at: string;
  items?: OrderItem[]; status_history?: OrderStatusHistory[]; profile?: Profile; payments?: Payment[];
}

export interface Offer {
  id: string; title: string; code: string; discount_type: 'percentage' | 'flat';
  discount: number; min_order: number; max_uses: number | null; used_count: number;
  product?: string | null; product_id?: string | null; product_name?: string | null; productName?: string | null;
  percentage?: number;
  reason?: string | null;
  is_active: boolean; valid_from: string; valid_until: string; created_at: string;
  is_expired?: boolean; is_expiring_soon?: boolean; status_label?: string; time_remaining_ms?: number | null;
}

export type BulkRequestStatus = 'pending' | 'contacted' | 'quoted' | 'closed';

export interface BulkRequest {
  id: string; user_id: string | null; name?: string; product: string; quantity: string; contact: string;
  email: string | null; notes: string | null; status: BulkRequestStatus; order_amount?: number; delivery_district?: string;
  admin_notes: string | null; created_at: string; updated_at: string;
}

export type NotificationType = 'order_update' | 'offer' | 'community' | 'news' | 'stock_alert' | 'system';

export interface Notification {
  id: string; user_id: string; type: NotificationType; title: string; message: string;
  link: string | null; is_read: boolean; created_at: string;
}

export type PostCategory = 'organic_farming' | 'fertilizer_discussion' | 'crop_care' | 'success_stories' | 'general' | 'showcase';

export interface CommunityPost {
  id: string; user_id: string; category: PostCategory; title: string; content: string;
  image_url: string | null; before_image_url?: string | null; after_image_url?: string | null;
  products_used?: string[]; plant_growth?: string;
  likes_count: number; comments_count: number;
  is_pinned: boolean; is_deleted: boolean; created_at: string; updated_at: string;
  author?: Profile; liked_by_user?: boolean;
}

export interface PostComment {
  id: string; post_id: string; user_id: string; parent_id: string | null; content: string;
  is_deleted: boolean; created_at: string; updated_at: string;
  author?: Profile; replies?: PostComment[];
}

export type NewsCategory = 'crop_advisory' | 'government_schemes' | 'weather_alerts' | 'ecocrisp_updates';

export interface NewsArticle {
  id: string; author_id: string | null; category: NewsCategory; title: string; slug: string;
  excerpt: string; content: string; cover_image: string | null;
  source?: string; source_url?: string | null;
  is_published: boolean; is_pinned: boolean; views_count: number;
  published_at: string | null; created_at: string; updated_at: string;
  author?: Profile; bookmarked_by_user?: boolean;
}

export interface ServicePincode {
  pincode: string; area_name: string; district: string;
  is_serviceable: boolean; delivery_days: number;
}

export interface CartItem {
  product_id: string; name: string; name_ta: string; image: string; pack_size: string;
  price: number; mrp: number; stock: number; quantity: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean; data?: T; message?: string; error?: string;
}

export interface PaginatedResponse<T> {
  data: T[]; total: number; page: number; limit: number; has_more: boolean;
}

export interface LoginForm { email: string; password: string; }

export interface RegisterForm {
  full_name: string; email: string; phone?: string; password: string;
  confirm_password: string; agree_terms: boolean; notify_email?: boolean;
}

export interface CheckoutForm {
  use_profile: boolean; full_name: string; phone: string; email?: string;
  address_line: string; village: string; district: string; state: string; pincode: string;
  payment_method: PaymentMethod; promo_code: string;
}

export interface ProductForm {
  name: string; name_ta: string; category_id: string; description: string; description_ta: string;
  benefits: string; usage_guidelines: string; dosage: string; safety_info: string;
  pack_size: string; manufacturer: string; mfg_date: string; exp_date: string;
  price: number; mrp: number; stock: number; low_stock_alert?: number; badge: string; suitable_crops: string[];
  is_published: boolean; is_featured: boolean;
}

export interface AdminLoginForm { email: string; password: string; }
export interface OtpForm { otp: string; }

export interface RazorpayCreateOrderResponse {
  order_id: string; order_number: string; razorpay_order_id: string;
  amount: number; currency: string; key_id: string;
}

export interface RazorpayVerifyPayload {
  order_id: string; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string;
}

export interface ProductFilters {
  search: string; category_id: string; crop: string; min_price: number; max_price: number;
  in_stock_only: boolean; sort: 'relevance' | 'price_asc' | 'price_desc' | 'name_asc' | 'newest';
}
