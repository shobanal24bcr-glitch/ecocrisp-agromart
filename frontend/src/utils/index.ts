import type { OrderStatus, PaymentStatus } from '../types';
import { ORDER_STATUS_CONFIG, PAYMENT_STATUS_CONFIG } from '../constants';

export function formatPrice(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function discountPercent(price: number, mrp: number): number {
  if (mrp <= 0 || mrp <= price) return 0;
  return Math.round((1 - price / mrp) * 100);
}

export function slugify(text: string): string {
  return text.toLowerCase().trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(dateStr: string, lang = 'en'): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.floor((now - then) / 1000);
  const isTa = lang === 'ta';
  if (diff < 60) return isTa ? 'சற்று முன்' : 'Just now';
  if (diff < 3600) return isTa ? `${Math.floor(diff / 60)} நிமிடம் முன்` : `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return isTa ? `${Math.floor(diff / 3600)} மணிநேரம் முன்` : `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return isTa ? `${Math.floor(diff / 86400)} நாள் முன்` : `${Math.floor(diff / 86400)}d ago`;
  return formatDate(dateStr);
}

export function getStatusBadgeClass(status: OrderStatus): string {
  const c = ORDER_STATUS_CONFIG[status]?.color ?? 'gray';
  const map: Record<string, string> = {
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    teal:   'bg-teal-50 text-teal-700 border-teal-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    blue:   'bg-blue-50 text-blue-700 border-blue-200',
    cyan:   'bg-cyan-50 text-cyan-700 border-cyan-200',
    green:  'bg-green-50 text-green-700 border-green-200',
    red:    'bg-red-50 text-red-700 border-red-200',
    gray:   'bg-gray-50 text-gray-600 border-gray-200',
  };
  return map[c] ?? map.gray;
}

const TAMIL_STATUS_MAP: Record<OrderStatus, string> = {
  placed: 'ஆர்டர் பதிவு செய்யப்பட்டது',
  confirmed: 'உறுதி செய்யப்பட்டது',
  packed: 'பேக்கிங் செய்யப்பட்டது',
  shipped: 'அனுப்பப்பட்டது',
  out_for_delivery: 'டெலிவரிக்கு புறப்பட்டது',
  delivered: 'டெலிவரி செய்யப்பட்டது',
  cancelled: 'ரத்து செய்யப்பட்டது',
  return_requested: 'ரிட்டர்ன் கோரப்பட்டது',
  return_approved: 'ரிட்டர்ன் பிக்அப் ஒதுக்கப்பட்டது',
  returned: 'திருப்பி அனுப்பப்பட்டது',
  refunded: 'பணம் திருப்பி அளிக்கப்பட்டது',
};

export function getStatusLabel(status: OrderStatus, lang = 'en'): string {
  if (lang === 'ta' && TAMIL_STATUS_MAP[status]) {
    return TAMIL_STATUS_MAP[status];
  }
  return ORDER_STATUS_CONFIG[status]?.label ?? status;
}

const COLOR_BADGE_MAP: Record<string, string> = {
  yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  teal:   'bg-teal-50 text-teal-700 border-teal-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  blue:   'bg-blue-50 text-blue-700 border-blue-200',
  cyan:   'bg-cyan-50 text-cyan-700 border-cyan-200',
  green:  'bg-green-50 text-green-700 border-green-200',
  red:    'bg-red-50 text-red-700 border-red-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
  gray:   'bg-gray-50 text-gray-600 border-gray-200',
};

export function getPaymentStatusBadgeClass(status: PaymentStatus | string): string {
  const c = PAYMENT_STATUS_CONFIG[status]?.color ?? 'gray';
  return COLOR_BADGE_MAP[c] ?? COLOR_BADGE_MAP.gray;
}

const TAMIL_PAYMENT_STATUS_MAP: Record<string, string> = {
  pending: 'நிலுவையில் உள்ளது',
  processing: 'செயலாக்கத்தில் உள்ளது',
  paid: 'செலுத்தப்பட்டது',
  failed: 'தோல்வியடைந்தது',
  cancelled: 'ரத்து செய்யப்பட்டது',
  refunded: 'பணம் திருப்பி அளிக்கப்பட்டது',
};

export function getPaymentStatusLabel(status: PaymentStatus | string, lang = 'en'): string {
  if (lang === 'ta' && TAMIL_PAYMENT_STATUS_MAP[status]) {
    return TAMIL_PAYMENT_STATUS_MAP[status];
  }
  return PAYMENT_STATUS_CONFIG[status]?.label ?? status;
}

/**
 * Mask approximately 1/4th of the order ID for delivered customer orders.
 * e.g., "VT-2026-01002" -> "VT-20****01002"
 */
export function maskOrderId(orderNumber: string): string {
  if (!orderNumber || typeof orderNumber !== 'string') return '';
  const len = orderNumber.length;
  if (len <= 4) return '****';
  const hideCount = Math.max(3, Math.ceil(len / 4));
  const start = Math.floor((len - hideCount) / 2);
  return orderNumber.slice(0, start) + '*'.repeat(hideCount) + orderNumber.slice(start + hideCount);
}

/**
 * Translates notification title & message to Tamil when active language is 'ta'.
 */
export function translateNotification(title: string, message: string, lang = 'en'): { title: string; message: string } {
  if (lang !== 'ta') return { title, message };

  let tTitle = title;
  let tMsg = message;

  if (/order placed/i.test(title)) tTitle = 'ஆர்டர் பதிவு செய்யப்பட்டது';
  else if (/order confirmed/i.test(title)) tTitle = 'ஆர்டர் உறுதி செய்யப்பட்டது';
  else if (/order packed/i.test(title)) tTitle = 'ஆர்டர் பேக் செய்யப்பட்டது';
  else if (/order shipped/i.test(title)) tTitle = 'ஆர்டர் அனுப்பப்பட்டது';
  else if (/out for delivery/i.test(title)) tTitle = 'டெலிவரிக்கு புறப்பட்டது';
  else if (/order delivered/i.test(title)) tTitle = 'ஆர்டர் டெலிவரி செய்யப்பட்டது';
  else if (/order cancelled/i.test(title)) tTitle = 'ஆர்டர் ரத்து செய்யப்பட்டது';
  else if (/order returned/i.test(title)) tTitle = 'ஆர்டர் திருப்பி அனுப்பப்பட்டது';
  else if (/order refunded/i.test(title)) tTitle = 'பணம் திருப்பி அளிக்கப்பட்டது';
  else if (/payment successful|payment received/i.test(title)) tTitle = 'கட்டணம் வெற்றிகரமாக பெறப்பட்டது';
  else if (/payment failed/i.test(title)) tTitle = 'கட்டணம் தோல்வியடைந்தது';
  else if (/low stock|stock alert/i.test(title)) tTitle = 'பொருள் இருப்பு எச்சரிக்கை';
  else if (/offer|discount/i.test(title)) tTitle = 'சிறப்பு சலுகை அறிவிப்பு';

  tMsg = tMsg
    .replace(/Your order\s+(VT-[\w-]+)\s+has been placed successfully\./i, 'உங்கள் ஆர்டர் $1 வெற்றிகரமாக பதிவு செய்யப்பட்டது.')
    .replace(/Your order\s+(VT-[\w-]+)\s+has been updated:\s*(.*)\./i, 'உங்கள் ஆர்டர் $1 நிலை புதுப்பிக்கப்பட்டது: $2.')
    .replace(/Order Placed/gi, 'ஆர்டர் செய்யப்பட்டது')
    .replace(/Confirmed/gi, 'உறுதி செய்யப்பட்டது')
    .replace(/Packed/gi, 'பேக் செய்யப்பட்டது')
    .replace(/Shipped/gi, 'அனுப்பப்பட்டது')
    .replace(/Out for Delivery/gi, 'டெலிவரிக்கு புறப்பட்டது')
    .replace(/Delivered/gi, 'டெலிவரி செய்யப்பட்டது')
    .replace(/Cancelled/gi, 'ரத்து செய்யப்பட்டது');

  return { title: tTitle, message: tMsg };
}

export function generateImagePath(bucket: string, filename: string): string {
  const ext = filename.split('.').pop();
  const id = crypto.randomUUID();
  return `${bucket}/${id}.${ext}`;
}

export function isValidImageFile(file: File): boolean {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  return allowed.includes(file.type) && file.size <= 5 * 1024 * 1024;
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max).trimEnd() + '…';
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

export function calcDeliveryCharge(_subtotal = 0, _freeAbove = 0, _charge = 0): number {
  return 0;
}

export type CustomerTier = 'normal';

export function getCustomerTier(
  _orderCount?: number,
  _totalSpent?: number,
  _lastOrderDate?: string | Date | null
): CustomerTier {
  return 'normal';
}

export * from './translator';
