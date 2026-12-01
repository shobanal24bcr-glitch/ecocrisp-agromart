import { Product } from '../models/Product';
import { Category } from '../models/Category';
import { Offer, BulkRequest, Notification, ContactMessage } from '../models/Misc';
import { NewsArticle } from '../models/Community';
import { Order } from '../models/Order';
import { User } from '../models/User';
import { getSettings } from '../models/Settings';
import { AiAssistantLog, AiActionType } from '../models/AiAssistantLog';
import { sendCustomEmail } from './emailService';
import {
  emitAdminUpdate, emitProductBackInStock, emitCategoryUpdate,
  emitProductUpdate, emitProductDelete, emitOfferUpdate, emitNewsArticleUpdate,
  emitOrderUpdate, emitProductStockUpdate,
} from '../sockets/io';

// ─────────────────────────────────────────────────────────────────────────
// Every function here performs a real database operation and writes an
// AiAssistantLog entry (with a "before" snapshot where relevant) so the
// action shows up in chat history and can be undone.
// ─────────────────────────────────────────────────────────────────────────

function slugify(text: string): string {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function log(admin: string, actionType: AiActionType, summary: string, opts: {
  targetModel?: string; targetId?: string; beforeState?: unknown; afterState?: unknown;
} = {}) {
  await AiAssistantLog.create({ admin, actionType, summary, ...opts });
}

export async function findProductByIdentifier(identifier: string) {
  const query = identifier.trim();
  let product = await Product.findOne({ slug: slugify(query) });
  if (!product) {
    product = await Product.findOne({ name: { $regex: `^${query}$`, $options: 'i' } });
  }
  if (!product) {
    product = await Product.findOne({ name: { $regex: query, $options: 'i' } });
  }
  return product;
}

// ── Products ──────────────────────────────────────────────────────────────

export interface ProductInput {
  name: string; nameTa?: string; description?: string; descriptionTa?: string;
  benefits?: string; benefitsTa?: string; usageGuidelines?: string; usageTa?: string;
  dosage?: string; safetyInfo?: string; safetyTa?: string; packSize?: string;
  manufacturer?: string; price?: number; mrp?: number; stock?: number;
  category?: string; suitableCrops?: string[]; isPublished?: boolean;
  imageUrl?: string; mfgDate?: string; expDate?: string;
}

export async function createProduct(admin: string, input: ProductInput) {
  if (!input.name || !input.name.trim()) throw new Error('Product name is required.');
  const existing = await Product.findOne({ name: { $regex: `^${input.name.trim()}$`, $options: 'i' } });
  if (existing) {
    return { skipped: true, product: existing };
  }

  let categoryId = undefined;
  if (input.category) {
    let cat = await Category.findOne({ name: { $regex: `^${input.category.trim()}$`, $options: 'i' } });
    if (!cat) cat = await Category.create({ name: input.category.trim() });
    categoryId = cat._id;
  }

  const slug = slugify(input.name) + '-' + Date.now().toString(36);
  const images = input.imageUrl ? [{ url: input.imageUrl, is_primary: true }] : [];

  const product = await Product.create({
    name: input.name.trim(), name_ta: input.nameTa ?? '',
    slug,
    description: input.description ?? '', description_ta: input.descriptionTa ?? '',
    benefits: input.benefits ?? '', benefits_ta: input.benefitsTa ?? '',
    usage_guidelines: input.usageGuidelines ?? '', usage_ta: input.usageTa ?? '',
    dosage: input.dosage ?? '', safety_info: input.safetyInfo ?? '', safety_ta: input.safetyTa ?? '',
    pack_size: input.packSize ?? '1 KG', manufacturer: input.manufacturer ?? 'EcoCrisp Agromart',
    price: input.price ?? 0, mrp: input.mrp ?? input.price ?? 0,
    stock: input.stock ?? 0,
    category: categoryId,
    suitable_crops: input.suitableCrops ?? [],
    isPublished: input.isPublished ?? true,
    is_published: input.isPublished ?? true,
    images,
    mfgDate: input.mfgDate ? new Date(input.mfgDate) : undefined,
    expDate: input.expDate ? new Date(input.expDate) : undefined,
    createdBy: admin,
  });

  await log(admin, 'create_product', `Created product "${product.name}"`, {
    targetModel: 'Product', targetId: String(product._id), afterState: product.toObject(),
  });

  emitProductUpdate(product);
  emitAdminUpdate('products', 'create', product);
  return { skipped: false, product };
}

export async function updateProduct(admin: string, identifier: string, updates: Partial<ProductInput> & { isFeatured?: boolean }) {
  const product = await findProductByIdentifier(identifier);
  if (!product) throw new Error(`Couldn't find a product matching "${identifier}".`);

  const before = product.toObject();
  const oldStock = before.stock;

  const {
    name, nameTa, description, descriptionTa, benefits, benefitsTa,
    usageGuidelines, usageTa, dosage, safetyInfo, safetyTa, packSize,
    manufacturer, price, mrp, stock, category, suitableCrops, isPublished,
    isFeatured, imageUrl, mfgDate, expDate,
  } = updates;

  if (name !== undefined) product.name = name;
  if (nameTa !== undefined) product.nameTa = nameTa;
  if (description !== undefined) product.description = description;
  if (descriptionTa !== undefined) product.descriptionTa = descriptionTa;
  if (benefits !== undefined) product.benefits = benefits;
  if (benefitsTa !== undefined) product.benefitsTa = benefitsTa;
  if (usageGuidelines !== undefined) product.usageGuidelines = usageGuidelines;
  if (usageTa !== undefined) product.usageTa = usageTa;
  if (dosage !== undefined) product.dosage = dosage;
  if (safetyInfo !== undefined) product.safetyInfo = safetyInfo;
  if (safetyTa !== undefined) product.safetyTa = safetyTa;
  if (packSize !== undefined) product.packSize = packSize;
  if (manufacturer !== undefined) product.manufacturer = manufacturer;
  if (price !== undefined) product.price = price;
  if (mrp !== undefined) product.mrp = mrp;
  if (stock !== undefined) product.stock = stock;
  if (suitableCrops !== undefined) product.suitableCrops = suitableCrops;
  if (isPublished !== undefined) product.isPublished = isPublished;
  if (isFeatured !== undefined) product.isFeatured = isFeatured;
  if (imageUrl) {
    product.images = [{ url: imageUrl, isPrimary: true } as any];
  }
  if (category) {
    let cat = await Category.findOne({ name: { $regex: `^${category.trim()}$`, $options: 'i' } });
    if (!cat) cat = await Category.create({ name: category.trim() });
    product.category = cat._id as any;
  }
  if (mfgDate) product.mfgDate = new Date(mfgDate);
  if (expDate) product.expDate = new Date(expDate);
  await product.save();

  await log(admin, 'update_product', `Updated product "${product.name}"`, {
    targetModel: 'Product', targetId: String(product._id), beforeState: before, afterState: product.toObject(),
  });

  emitProductUpdate(product);
  emitAdminUpdate('products', 'update', product);

  // If item was previously out of stock and is now back in stock, broadcast to customers!
  if (oldStock === 0 && product.stock > 0) {
    emitProductBackInStock({ id: String(product._id), name: product.name, slug: product.slug, stock: product.stock });
    try {
      const users = await User.find({ role: 'customer' }).limit(50);
      for (const u of users) {
        await Notification.create({
          user: u._id,
          type: 'stock_alert',
          title: `🌱 ${product.name} is Back in Stock!`,
          message: `Great news! ${product.name} has been restocked (${product.stock} units available). Order now before it runs out!`,
          link: `/products/${product.slug}`,
        });
      }
    } catch {}
  }

  return product;
}

export async function updateStock(admin: string, identifier: string, stock: number) {
  const product = await updateProduct(admin, identifier, { stock });
  emitAdminUpdate('inventory', 'update', product);
  return product;
}

export async function findProductForDeletion(identifier: string) {
  const product = await findProductByIdentifier(identifier);
  if (!product) throw new Error(`Couldn't find a product matching "${identifier}".`);
  return product;
}

export async function deleteProduct(admin: string, identifier: string) {
  const product = await findProductByIdentifier(identifier);
  if (!product) throw new Error(`Couldn't find a product matching "${identifier}".`);

  const before = product.toObject();
  await Product.findByIdAndUpdate(product._id, { isDeleted: true, deletedAt: new Date() });

  await log(admin, 'delete_product', `Deleted product "${product.name}"`, {
    targetModel: 'Product', targetId: String(product._id), beforeState: before,
  });

  emitProductDelete(String(product._id));
  emitAdminUpdate('products', 'delete', { id: String(product._id) });
  return before;
}

export async function searchProducts(query: string) {
  const regex = { $regex: query, $options: 'i' };
  return Product.find({ $or: [{ name: regex }, { description: regex }, { manufacturer: regex }] })
    .limit(15)
    .sort({ updatedAt: -1 });
}

export async function bulkUpdatePrices(admin: string, opts: { categoryName?: string; percentChange?: number; newPrice?: number }) {
  const filter: Record<string, unknown> = {};
  if (opts.categoryName) {
    const cat = await Category.findOne({ name: { $regex: `^${opts.categoryName.trim()}$`, $options: 'i' } });
    if (!cat) throw new Error(`Couldn't find category "${opts.categoryName}".`);
    filter.category = cat._id;
  }

  const products = await Product.find(filter);
  if (products.length === 0) throw new Error('No matching products found to update.');

  const before = products.map((p) => ({ id: String(p._id), price: p.price }));

  for (const p of products) {
    if (typeof opts.newPrice === 'number') {
      p.price = opts.newPrice;
    } else if (typeof opts.percentChange === 'number') {
      p.price = Math.round(p.price * (1 + opts.percentChange / 100));
    }
    await p.save();
  }

  await log(admin, 'bulk_update_prices', `Updated prices for ${products.length} product(s)`, {
    targetModel: 'Product', beforeState: before,
  });

  emitAdminUpdate('products', 'bulk', { count: products.length });
  return { count: products.length };
}

// ── Categories ───────────────────────────────────────────────────────────

export async function createCategory(admin: string, input: { name: string; nameTa?: string; description?: string; icon?: string }) {
  if (!input.name || !input.name.trim()) throw new Error('Category name is required.');
  const existing = await Category.findOne({ name: { $regex: `^${input.name.trim()}$`, $options: 'i' } });
  if (existing) return { skipped: true, category: existing };

  const category = await Category.create({
    name: input.name.trim(), nameTa: input.nameTa ?? '', description: input.description ?? '', icon: input.icon ?? 'Leaf',
  });

  await log(admin, 'create_category', `Created category "${category.name}"`, {
    targetModel: 'Category', targetId: String(category._id), afterState: category.toObject(),
  });

  emitCategoryUpdate('create', category);
  return { skipped: false, category };
}

export async function listCategories() {
  const categories = await Category.find().sort({ order: 1, name: 1 });
  return categories.map((c) => ({
    name: c.name,
    nameTa: c.nameTa,
    description: c.description,
    icon: c.icon,
    isActive: c.isActive,
  }));
}

// ── Offers ───────────────────────────────────────────────────────────────

export interface OfferInput {
  code: string; description?: string; discountType?: 'percentage' | 'flat';
  discountValue: number; minOrderValue?: number; maxDiscount?: number;
  validFrom?: string; validUntil?: string;
}

export async function listOffers(_admin?: string, activeOnly?: boolean) {
  const filter = activeOnly ? { isActive: true } : {};
  const offers = await Offer.find(filter).sort({ createdAt: -1 });
  return offers.map((o) => ({
    code: o.code,
    description: o.description,
    discountType: o.discountType,
    discountValue: o.discountValue,
    minOrderValue: o.minOrderValue,
    maxDiscount: o.maxDiscount,
    isActive: o.isActive,
    validUntil: o.validUntil ? o.validUntil.toISOString().slice(0, 10) : undefined,
  }));
}

export async function createOffer(admin: string, input: OfferInput) {
  if (!input.code) throw new Error('An offer code is required.');
  const offer = await Offer.create({
    code: input.code.toUpperCase(),
    description: input.description ?? '',
    discountType: input.discountType ?? 'percentage',
    discountValue: input.discountValue,
    minOrderValue: input.minOrderValue ?? 0,
    maxDiscount: input.maxDiscount,
    validFrom: input.validFrom ? new Date(input.validFrom) : undefined,
    validUntil: input.validUntil ? new Date(input.validUntil) : undefined,
  });

  await log(admin, 'create_offer', `Created offer "${offer.code}"`, {
    targetModel: 'Offer', targetId: String(offer._id), afterState: offer.toObject(),
  });

  emitOfferUpdate('create', offer);
  return offer;
}

export async function deleteExpiredOffers(admin: string) {
  const expired = await Offer.find({ validUntil: { $lt: new Date() } });
  if (expired.length === 0) return { count: 0 };

  const before = expired.map((o) => o.toObject());
  await Offer.deleteMany({ _id: { $in: expired.map((o) => o._id) } });

  await log(admin, 'delete_offer', `Deleted ${expired.length} expired offer(s)`, {
    targetModel: 'Offer', beforeState: before,
  });

  emitOfferUpdate('delete', { count: expired.length });
  return { count: expired.length };
}

export async function deleteOffer(admin: string, code: string) {
  const offer = await Offer.findOne({ code: code.toUpperCase() });
  if (!offer) throw new Error(`Offer "${code}" not found.`);
  const before = offer.toObject();
  await Offer.findByIdAndUpdate(offer._id, { isDeleted: true, deletedAt: new Date() });
  await log(admin, 'delete_offer', `Deleted offer "${offer.code}"`, {
    targetModel: 'Offer', beforeState: before,
  });
  emitOfferUpdate('delete', { code: offer.code, id: String(offer._id) });
  return before;
}

// ── News ─────────────────────────────────────────────────────────────────

export async function listNewsArticles(category?: string) {
  const filter = category ? { category } : {};
  const news = await NewsArticle.find(filter).sort({ createdAt: -1 }).limit(10);
  return news.map((n) => ({
    title: n.title,
    summary: n.summary,
    category: n.category,
    createdAt: n.createdAt,
  }));
}

export async function deleteNewsArticle(admin: string, identifier: string) {
  const article = await NewsArticle.findOne({
    $or: [{ slug: identifier }, { title: { $regex: `^${identifier}$`, $options: 'i' } }],
  });
  if (!article) throw new Error(`News article "${identifier}" not found.`);
  const before = article.toObject();
  await NewsArticle.findByIdAndDelete(article._id);
  await log(admin, 'delete_offer', `Deleted news article "${article.title}"`, {
    targetModel: 'NewsArticle', beforeState: before,
  });
  emitNewsArticleUpdate('delete', { id: String(article._id), _id: article._id });
  return before;
}

// ── Contact Messages ─────────────────────────────────────────────────────

export async function listContactMessages(status?: string) {
  const filter = status ? { status } : {};
  const msgs = await ContactMessage.find(filter).sort({ createdAt: -1 }).limit(20);
  return msgs.map((m) => ({
    id: String(m._id),
    name: m.name,
    email: m.email,
    subject: m.subject,
    message: m.message,
    status: m.status,
    createdAt: m.createdAt,
  }));
}

export async function replyContactMessage(admin: string, id: string, replyMessage: string) {
  const msg = await ContactMessage.findById(id);
  if (!msg) throw new Error(`Contact message "${id}" not found.`);
  msg.adminReply = replyMessage;
  msg.status = 'responded';
  msg.repliedAt = new Date();
  await msg.save();

  if (msg.user) {
    await Notification.create({
      user: msg.user,
      type: 'contact_reply',
      title: 'Reply to your message',
      message: replyMessage,
    });
  }
  try {
    if (msg.email) await sendCustomEmail(msg.email, `Reply to: ${msg.subject || 'Your message'}`, replyMessage);
  } catch {}

  emitAdminUpdate('contact_messages', 'update', msg);
  return { id: String(msg._id), name: msg.name, status: msg.status };
}

export async function publishNews(admin: string, input: { title: string; titleTa?: string; summary?: string; content: string; category?: string }) {
  if (!input.title || !input.content) throw new Error('A news title and content are required.');
  const slug = slugify(input.title) + '-' + Date.now().toString(36);

  const article = await NewsArticle.create({
    title: input.title, titleTa: input.titleTa ?? '', slug,
    summary: input.summary ?? '', content: input.content,
    category: input.category ?? 'general', isPublished: true,
  });

  await log(admin, 'publish_news', `Published news "${article.title}"`, {
    targetModel: 'NewsArticle', targetId: String(article._id), afterState: article.toObject(),
  });

  emitNewsArticleUpdate('create', article);
  return article;
}

// ── Reports ──────────────────────────────────────────────────────────────

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_DISPLAY = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface SalesReportFilter {
  period?: string;
  month?: string | number;
  year?: number;
  fromDate?: string;
  toDate?: string;
}

export async function salesReportSummary(input: string | SalesReportFilter = 'all') {
  const now = new Date();
  const currentYear = now.getFullYear();

  let periodStr = typeof input === 'string'
    ? (input.trim().toLowerCase() || 'all')
    : (input.period ? input.period.trim().toLowerCase() : 'all');
  let monthVal: string | number | undefined = typeof input === 'object' ? input.month : undefined;
  let yearVal: number = typeof input === 'object' && input.year ? Number(input.year) : currentYear;

  // Check if periodStr is actually a month name (e.g. 'july', 'august')
  if (!monthVal && MONTH_NAMES.includes(periodStr)) {
    monthVal = periodStr;
  }

  let from: Date;
  let to: Date = new Date();
  let periodLabel = 'All Time';

  if (monthVal !== undefined) {
    let monthIdx = -1;
    if (typeof monthVal === 'number') {
      monthIdx = monthVal - 1; // 1-indexed to 0-indexed
    } else {
      const lower = String(monthVal).trim().toLowerCase();
      monthIdx = MONTH_NAMES.indexOf(lower);
      if (monthIdx === -1) {
        // Check partial match e.g. "jul"
        monthIdx = MONTH_NAMES.findIndex((m) => m.startsWith(lower.slice(0, 3)));
      }
    }

    if (monthIdx >= 0 && monthIdx <= 11) {
      from = new Date(yearVal, monthIdx, 1, 0, 0, 0, 0);
      to = new Date(yearVal, monthIdx + 1, 0, 23, 59, 59, 999);
      periodLabel = `${MONTH_DISPLAY[monthIdx]} ${yearVal}`;
    } else {
      from = new Date(yearVal, 0, 1, 0, 0, 0, 0);
      to = new Date(yearVal, 11, 31, 23, 59, 59, 999);
      periodLabel = `Year ${yearVal}`;
    }
  } else if (periodStr === 'today') {
    from = new Date(now);
    from.setHours(0, 0, 0, 0);
    to = new Date(now);
    to.setHours(23, 59, 59, 999);
    periodLabel = 'Today';
  } else if (periodStr === 'week' || periodStr === '7days') {
    from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    from.setHours(0, 0, 0, 0);
    periodLabel = 'Last 7 Days';
  } else if (periodStr === 'last_month') {
    const lastMonthIdx = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    const lastMonthYear = now.getMonth() === 0 ? currentYear - 1 : currentYear;
    from = new Date(lastMonthYear, lastMonthIdx, 1, 0, 0, 0, 0);
    to = new Date(lastMonthYear, lastMonthIdx + 1, 0, 23, 59, 59, 999);
    periodLabel = `${MONTH_DISPLAY[lastMonthIdx]} ${lastMonthYear}`;
  } else if (periodStr === 'month' || periodStr === 'this_month') {
    from = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    periodLabel = `${MONTH_DISPLAY[now.getMonth()]} ${now.getFullYear()}`;
  } else {
    // 'all', 'all_time', or default -> captures all non-cancelled orders
    from = new Date(0);
    to = new Date();
    periodLabel = 'All Time';
  }

  // Include non-cancelled orders
  const orders = await Order.find({
    createdAt: { $gte: from, $lte: to },
    status: { $ne: 'cancelled' },
  });

  const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalOrders = orders.length;
  const itemsSold = orders.reduce((sum, o) => sum + o.items.reduce((s, i) => s + (Number(i.quantity) || 0), 0), 0);
  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

  const productCounts = new Map<string, { qty: number; revenue: number }>();
  for (const o of orders) {
    for (const item of o.items) {
      const cur = productCounts.get(item.productName) ?? { qty: 0, revenue: 0 };
      cur.qty += Number(item.quantity) || 0;
      cur.revenue += Number(item.totalPrice) || ((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0));
      productCounts.set(item.productName, cur);
    }
  }
  const topProducts = [...productCounts.entries()]
    .sort((a, b) => b[1].qty - a[1].qty)
    .slice(0, 10)
    .map(([name, stat]) => ({ name, qty: stat.qty, revenue: stat.revenue }));

  const paymentMethods: Record<string, number> = {};
  for (const o of orders) {
    const key = o.paymentMethod || 'other';
    paymentMethods[key] = (paymentMethods[key] ?? 0) + 1;
  }

  const orderStatuses: Record<string, number> = {};
  for (const o of orders) {
    orderStatuses[o.status] = (orderStatuses[o.status] ?? 0) + 1;
  }

  const customerOrders = orders.map((o) => {
    const itemsDesc = (o.items || [])
      .map((i: any) => `${i.name || i.productName || 'Item'} (x${i.quantity || 1})`)
      .join(', ');
    return {
      orderNumber: o.orderNumber || String(o._id).slice(-6).toUpperCase(),
      customerName: o.deliveryName || (o.user as any)?.name || 'Customer',
      customerEmail: o.deliveryEmail || (o.user as any)?.email || 'N/A',
      customerPhone: o.deliveryPhone || (o.user as any)?.phone || 'N/A',
      itemsSummary: itemsDesc || 'N/A',
      total: o.total,
      paymentMethod: o.paymentMethod || 'COD',
      paymentStatus: o.paymentStatus || 'paid',
      status: o.status,
      date: o.createdAt,
    };
  });

  return {
    period: periodLabel,
    periodKey: periodStr,
    from,
    to,
    totalRevenue,
    totalOrders,
    itemsSold,
    avgOrderValue,
    topProducts,
    paymentMethods,
    orderStatuses,
    customerOrders,
  };
}

export async function updateCategory(admin: string, identifier: string, updates: { name?: string; nameTa?: string; description?: string; icon?: string; isActive?: boolean }) {
  const category = await Category.findOne({ name: { $regex: `^${identifier.trim()}$`, $options: 'i' } });
  if (!category) throw new Error(`Couldn't find category "${identifier}".`);
  const before = category.toObject();
  Object.assign(category, updates);
  await category.save();
  await log(admin, 'update_category', `Updated category "${category.name}"`, {
    targetModel: 'Category', targetId: String(category._id), beforeState: before, afterState: category.toObject(),
  });
  emitCategoryUpdate('update', category);
  return category;
}

export async function deleteCategory(admin: string, identifier: string) {
  const category = await Category.findOne({ name: { $regex: `^${identifier.trim()}$`, $options: 'i' } });
  if (!category) throw new Error(`Couldn't find category "${identifier}".`);
  const before = category.toObject();
  await Category.findByIdAndUpdate(category._id, { isDeleted: true, deletedAt: new Date() });
  // Products keep their category reference but it'll just point nowhere —
  // matches how the existing admin UI's manual delete already behaves.
  await log(admin, 'delete_category', `Deleted category "${category.name}"`, {
    targetModel: 'Category', targetId: String(category._id), beforeState: before,
  });
  emitCategoryUpdate('delete', { _id: String(category._id), id: String(category._id) });
  return before;
}

export async function reorderCategories(admin: string, orderedNames: string[]) {
  const updated: string[] = [];
  for (let i = 0; i < orderedNames.length; i++) {
    const cat = await Category.findOne({ name: { $regex: `^${orderedNames[i].trim()}$`, $options: 'i' } });
    if (cat) { cat.sortOrder = i; await cat.save(); updated.push(cat.name); }
  }
  await log(admin, 'reorder_categories', `Reordered ${updated.length} categories`, { targetModel: 'Category' });
  emitCategoryUpdate('update', { updated });
  emitAdminUpdate('categories', 'update');
  return { updated };
}

export async function assignProductCategory(admin: string, productIdentifier: string, categoryName: string) {
  return updateProduct(admin, productIdentifier, { category: categoryName });
}

// ── Inventory ────────────────────────────────────────────────────────────

export async function getLowStockProducts() {
  const products = await Product.find({ $expr: { $lt: ['$stock', '$lowStockAlert'] } }).sort({ stock: 1 });
  return products.map((p) => ({ name: p.name, stock: p.stock, lowStockAlert: p.lowStockAlert }));
}

export async function restockProduct(admin: string, identifier: string, addQuantity: number) {
  const product = await findProductByIdentifier(identifier);
  if (!product) throw new Error(`Couldn't find a product matching "${identifier}".`);
  const before = product.toObject();
  product.stock = (product.stock ?? 0) + addQuantity;
  await product.save();
  await log(admin, 'update_stock', `Restocked "${product.name}" by +${addQuantity} (now ${product.stock})`, {
    targetModel: 'Product', targetId: String(product._id), beforeState: before, afterState: product.toObject(),
  });
  emitAdminUpdate('inventory', 'update', product);
  emitAdminUpdate('products', 'update', product);
  return product;
}

export async function reduceStock(admin: string, identifier: string, reduceQuantity: number) {
  const product = await findProductByIdentifier(identifier);
  if (!product) throw new Error(`Couldn't find a product matching "${identifier}".`);
  const before = product.toObject();
  product.stock = Math.max(0, (product.stock ?? 0) - reduceQuantity);
  await product.save();
  await log(admin, 'update_stock', `Reduced stock of "${product.name}" by ${reduceQuantity} (now ${product.stock})`, {
    targetModel: 'Product', targetId: String(product._id), beforeState: before, afterState: product.toObject(),
  });
  emitAdminUpdate('inventory', 'update', product);
  emitAdminUpdate('products', 'update', product);
  return product;
}

export async function inventoryReport() {
  const products = await Product.find();
  const totalStockValue = products.reduce((sum, p) => sum + p.stock * p.price, 0);
  const lowStock = products.filter((p) => p.stock < p.lowStockAlert);
  const outOfStock = products.filter((p) => p.stock === 0);
  return {
    totalProducts: products.length,
    totalStockValue,
    lowStockCount: lowStock.length,
    outOfStockCount: outOfStock.length,
    lowStockItems: lowStock.slice(0, 10).map((p) => ({ name: p.name, stock: p.stock })),
  };
}

// ── Orders ───────────────────────────────────────────────────────────────

async function findOrderByNumber(orderNumber: string) {
  const cleaned = String(orderNumber).replace(/^#/, '').trim();
  const order = await Order.findOne({ orderNumber: { $regex: cleaned, $options: 'i' } });
  if (!order) throw new Error(`Couldn't find order "${orderNumber}".`);
  return order;
}

export async function listOrders(filter: { status?: string; today?: boolean } = {}) {
  const query: Record<string, unknown> = {};
  if (filter.status) query.status = filter.status;
  if (filter.today) {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    query.createdAt = { $gte: from };
  }
  const orders = await Order.find(query).sort({ createdAt: -1 }).limit(30);
  return orders.map((o) => ({ orderNumber: o.orderNumber, status: o.status, total: o.total, customer: o.deliveryName, createdAt: o.createdAt }));
}

export async function searchOrders(query: string) {
  const regex = { $regex: query, $options: 'i' };
  const orders = await Order.find({ $or: [{ orderNumber: regex }, { deliveryName: regex }, { deliveryPhone: regex }] }).limit(15);
  return orders.map((o) => ({ orderNumber: o.orderNumber, status: o.status, total: o.total, customer: o.deliveryName }));
}

const VALID_ORDER_STATUSES = ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'];

export async function updateOrderStatus(admin: string, orderNumber: string, status: string, note?: string) {
  if (!VALID_ORDER_STATUSES.includes(status)) throw new Error(`"${status}" is not a valid order status.`);
  const order = await findOrderByNumber(orderNumber);
  const before = { status: order.status };
  order.status = status as any;
  order.statusHistory.push({ status: status as any, note, updatedBy: admin as any, createdAt: new Date() });
  await order.save();
  await log(admin, 'update_order_status', `Order ${order.orderNumber} → ${status}`, {
    targetModel: 'Order', targetId: String(order._id), beforeState: before, afterState: { status },
  });
  emitOrderUpdate(String(order._id), order);
  emitAdminUpdate('orders', 'update', order);
  return order;
}

export async function cancelOrder(admin: string, orderNumber: string, reason?: string) {
  const order = await findOrderByNumber(orderNumber);
  const before = { status: order.status };
  order.status = 'cancelled';
  order.statusHistory.push({ status: 'cancelled', note: reason ?? 'Cancelled by admin', updatedBy: admin as any, createdAt: new Date() });
  await order.save();
  await log(admin, 'cancel_order', `Cancelled order ${order.orderNumber}`, {
    targetModel: 'Order', targetId: String(order._id), beforeState: before,
  });
  emitOrderUpdate(String(order._id), order);
  emitAdminUpdate('orders', 'update', order);
  return order;
}

// NOTE: this records the refund in our own DB only — it does NOT call the
// Razorpay refund API. Wire that up separately if you need the money to
// actually move; this just tracks refund status/amount for bookkeeping.
export async function refundOrder(admin: string, orderNumber: string, amount?: number) {
  const order = await findOrderByNumber(orderNumber);
  const before = { refundStatus: order.refundStatus, paymentStatus: order.paymentStatus };
  order.refundStatus = 'refunded';
  order.refundAmount = amount ?? order.total;
  order.paymentStatus = 'refunded';
  await order.save();
  await log(admin, 'refund_order', `Recorded refund of ₹${order.refundAmount} for order ${order.orderNumber} (not sent to payment gateway)`, {
    targetModel: 'Order', targetId: String(order._id), beforeState: before,
  });
  emitOrderUpdate(String(order._id), order);
  emitAdminUpdate('orders', 'update', order);
  return order;
}

export async function getInvoiceData(orderNumber: string) {
  const order = await findOrderByNumber(orderNumber);
  return {
    orderNumber: order.orderNumber, date: order.createdAt, customer: order.deliveryName,
    address: order.deliveryAddress, items: order.items, subtotal: order.subtotal,
    discount: order.discount, deliveryCharge: order.deliveryCharge, total: order.total,
    paymentMethod: order.paymentMethod, paymentStatus: order.paymentStatus,
  };
}

export async function trackOrder(orderNumber: string) {
  const order = await findOrderByNumber(orderNumber);
  return {
    orderNumber: order.orderNumber, status: order.status, trackingId: order.trackingId ?? 'Not assigned yet',
    estimatedDelivery: order.estimatedDelivery, history: order.statusHistory,
  };
}

// ── Customers ────────────────────────────────────────────────────────────

export async function searchCustomers(query: string) {
  const regex = { $regex: query, $options: 'i' };
  const users = await User.find({ role: 'customer', $or: [{ name: regex }, { email: regex }, { phone: regex }] }).limit(15);
  return users.map((u) => ({ name: u.name, email: u.email, phone: u.phone }));
}

export async function getCustomerDetails(identifier: string) {
  const regex = { $regex: identifier, $options: 'i' };
  const user = await User.findOne({ role: 'customer', $or: [{ name: regex }, { email: regex }] });
  if (!user) throw new Error(`Couldn't find a customer matching "${identifier}".`);
  const orders = await Order.find({ user: user._id }).sort({ createdAt: -1 });
  const totalSpent = orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.total, 0);
  return {
    name: user.name, email: user.email, phone: user.phone,
    orderCount: orders.length, totalSpent,
    recentOrders: orders.slice(0, 5).map((o) => ({ orderNumber: o.orderNumber, total: o.total, status: o.status })),
  };
}

export async function sendCustomerNotification(admin: string, identifier: string, title: string, message: string) {
  const regex = { $regex: identifier, $options: 'i' };
  const user = await User.findOne({ role: 'customer', $or: [{ name: regex }, { email: regex }] });
  if (!user) throw new Error(`Couldn't find a customer matching "${identifier}".`);

  await Notification.create({ user: user._id, type: 'system', title, message });
  if (user.notifyEmail && user.email) {
    try { await sendCustomEmail(user.email, title, message); } catch { /* in-app notification still succeeds */ }
  }

  await log(admin, 'send_customer_notification', `Sent notification "${title}" to ${user.name}`, { targetModel: 'User', targetId: String(user._id) });
  return { sentTo: user.name };
}

export async function customerReportSummary() {
  const customers = await User.find({ role: 'customer' });
  const orders = await Order.find({ paymentStatus: 'paid' });
  const spendByUser = new Map<string, number>();
  for (const o of orders) spendByUser.set(String(o.user), (spendByUser.get(String(o.user)) ?? 0) + o.total);

  const topCustomers = [...spendByUser.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topDetails = await Promise.all(topCustomers.map(async ([userId, spent]) => {
    const u = await User.findById(userId);
    return { name: u?.name ?? 'Unknown', spent };
  }));

  return { totalCustomers: customers.length, topCustomers: topDetails };
}

// ── Bulk requests ────────────────────────────────────────────────────────

export async function listBulkRequests(status?: string) {
  const query = status ? { status } : {};
  const requests = await BulkRequest.find(query).sort({ createdAt: -1 }).limit(20);
  return requests.map((r) => ({ id: String(r._id), name: r.name, phone: r.phone, productInterest: r.productInterest, quantity: r.quantity, status: r.status }));
}

async function findBulkRequest(identifier: string) {
  const regex = { $regex: identifier, $options: 'i' };
  const req = await BulkRequest.findOne({ $or: [{ name: regex }, { phone: regex }, { email: regex }] });
  if (!req) throw new Error(`Couldn't find a bulk request matching "${identifier}".`);
  return req;
}

export async function acceptBulkRequest(admin: string, identifier: string) {
  const req = await findBulkRequest(identifier);
  req.status = 'contacted';
  await req.save();
  await log(admin, 'accept_bulk_request', `Accepted bulk request from ${req.name}`, { targetModel: 'BulkRequest', targetId: String(req._id) });
  return req;
}

export async function rejectBulkRequest(admin: string, identifier: string) {
  const req = await findBulkRequest(identifier);
  req.status = 'closed';
  await req.save();
  await log(admin, 'reject_bulk_request', `Closed bulk request from ${req.name}`, { targetModel: 'BulkRequest', targetId: String(req._id) });
  return req;
}

export async function contactBulkRequest(admin: string, identifier: string, message: string) {
  const req = await findBulkRequest(identifier);
  if (req.email) { try { await sendCustomEmail(req.email, 'Regarding your bulk order enquiry — EcoCrisp Agromart', message); } catch { /* ignore email failure */ } }
  req.status = 'contacted';
  await req.save();
  await log(admin, 'contact_bulk_request', `Contacted ${req.name} about bulk request`, { targetModel: 'BulkRequest', targetId: String(req._id) });
  return req;
}

export function generateQuotation(req: { name: string; productInterest: string; quantity: string }, unitPrice: number, discountPercent = 0) {
  const qty = parseFloat(req.quantity) || 0;
  const subtotal = qty * unitPrice;
  const discount = subtotal * (discountPercent / 100);
  return { customer: req.name, product: req.productInterest, quantity: qty, unitPrice, subtotal, discount, total: subtotal - discount };
}

// ── Contact info ─────────────────────────────────────────────────────────

export async function updateContactInfo(admin: string, updates: Partial<{
  phone: string; email: string; whatsapp: string; hours: string; hoursTa: string;
  address: string; addressTa: string; facebook: string; twitter: string; instagram: string;
}>) {
  const settings = await getSettings();
  const before = settings.toObject();
  Object.assign(settings, updates);
  await settings.save();
  await log(admin, 'update_contact_info', 'Updated company contact information', {
    targetModel: 'Settings', targetId: String(settings._id), beforeState: before, afterState: settings.toObject(),
  });
  emitAdminUpdate('settings', 'update', settings);
  return settings;
}

export async function undoAction(admin: string, logId: string) {
  const entry = await AiAssistantLog.findOne({ _id: logId, admin });
  if (!entry) throw new Error("Couldn't find that action to undo.");
  if (entry.undone) throw new Error('That action was already undone.');

  switch (entry.actionType) {
    case 'delete_product': {
      const snapshot = entry.beforeState as any;
      delete snapshot._id;
      await Product.create(snapshot);
      break;
    }
    case 'update_product':
    case 'update_stock': {
      const snapshot = entry.beforeState as any;
      await Product.findByIdAndUpdate(entry.targetId, snapshot);
      break;
    }
    case 'create_product': {
      await Product.findByIdAndDelete(entry.targetId);
      break;
    }
    case 'delete_offer': {
      const snapshots = entry.beforeState as any[];
      for (const s of snapshots) { delete s._id; await Offer.create(s); }
      break;
    }
    case 'bulk_update_prices': {
      const snapshots = entry.beforeState as { id: string; price: number }[];
      for (const s of snapshots) await Product.findByIdAndUpdate(s.id, { price: s.price });
      break;
    }
    case 'update_category': {
      const snapshot = entry.beforeState as any;
      await Category.findByIdAndUpdate(entry.targetId, snapshot);
      break;
    }
    case 'delete_category': {
      const snapshot = entry.beforeState as any;
      delete snapshot._id;
      await Category.create(snapshot);
      break;
    }
    case 'update_order_status':
    case 'cancel_order': {
      const snapshot = entry.beforeState as { status: string };
      await Order.findByIdAndUpdate(entry.targetId, { status: snapshot.status });
      break;
    }
    case 'refund_order': {
      const snapshot = entry.beforeState as { refundStatus: string; paymentStatus: string };
      await Order.findByIdAndUpdate(entry.targetId, snapshot);
      break;
    }
    case 'update_contact_info': {
      const snapshot = entry.beforeState as any;
      const { Settings } = await import('../models/Settings');
      await Settings.findByIdAndUpdate(entry.targetId, snapshot);
      break;
    }
    default:
      throw new Error('This action type cannot be undone automatically.');
  }

  entry.undone = true;
  await entry.save();
  emitAdminUpdate('all', 'update');
  return { success: true };
}

export async function getHistory(admin: string, limit = 50) {
  return AiAssistantLog.find({ admin }).sort({ createdAt: -1 }).limit(limit);
}
