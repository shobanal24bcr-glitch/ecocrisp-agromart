import mongoose, { Schema, Document, Types } from 'mongoose';

// ── Notification ────────────────────────────────────────────────────────
export interface INotification extends Document {
  user: Types.ObjectId;
  type: 'order_update' | 'offer' | 'community' | 'news' | 'stock_alert' | 'system';
  title: string; message: string; link?: string; isRead: boolean;
  createdAt: Date;
}
const notificationSchema = new Schema<INotification>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['order_update', 'offer', 'community', 'news', 'stock_alert', 'system'], default: 'system' },
  title: { type: String, required: true },
  message: { type: String, required: true },
  link: { type: String },
  isRead: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });
export const Notification = mongoose.model<INotification>('Notification', notificationSchema);

// ── Wishlist ─────────────────────────────────────────────────────────────
export interface IWishlist extends Document {
  user: Types.ObjectId; product: Types.ObjectId; createdAt: Date;
}
const wishlistSchema = new Schema<IWishlist>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
wishlistSchema.index({ user: 1, product: 1 }, { unique: true });
export const Wishlist = mongoose.model<IWishlist>('Wishlist', wishlistSchema);

// ── ServicePincode ───────────────────────────────────────────────────────
export interface IServicePincode extends Document {
  pincode: string; areaName: string; district: string;
  isServiceable: boolean; deliveryDays: number;
}
const servicePincodeSchema = new Schema<IServicePincode>({
  pincode: { type: String, required: true, unique: true },
  areaName: { type: String, default: '' },
  district: { type: String, default: '' },
  isServiceable: { type: Boolean, default: true },
  deliveryDays: { type: Number, default: 3 },
});
export const ServicePincode = mongoose.model<IServicePincode>('ServicePincode', servicePincodeSchema);

// ── Offer ────────────────────────────────────────────────────────────────
export interface IOffer extends Document {
  code: string; description: string;
  title?: string; reason?: string;
  product?: Types.ObjectId; productName?: string;
  discountType: 'percentage' | 'flat'; discountValue: number;
  minOrderValue: number; maxDiscount?: number;
  usageLimit?: number; usedCount: number;
  isActive: boolean; validFrom?: Date; validUntil?: Date;
  expiringNotified?: boolean;
  isDeleted?: boolean; deletedAt?: Date;
  createdAt: Date; updatedAt: Date;
}
const offerSchema = new Schema<IOffer>({
  code: { type: String, required: true, unique: true, uppercase: true },
  description: { type: String, default: '' },
  title: { type: String, default: '' },
  reason: { type: String, default: '' },
  product: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
  productName: { type: String, default: '' },
  discountType: { type: String, enum: ['percentage', 'flat'], default: 'percentage' },
  discountValue: { type: Number, required: true },
  minOrderValue: { type: Number, default: 0 },
  maxDiscount: { type: Number },
  usageLimit: { type: Number },
  usedCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  expiringNotified: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false, index: true },
  deletedAt: { type: Date },
  validFrom: { type: Date },
  validUntil: { type: Date },
}, { timestamps: true });
export const Offer = mongoose.model<IOffer>('Offer', offerSchema);

// ── BulkRequest ──────────────────────────────────────────────────────────
export interface IBulkRequest extends Document {
  user?: Types.ObjectId; name: string; phone: string; email: string;
  productInterest: string; quantity: string; orderAmount?: number;
  deliveryDistrict?: string; message?: string;
  status: 'pending' | 'contacted' | 'quoted' | 'closed';
  createdAt: Date; updatedAt: Date;
}
const bulkRequestSchema = new Schema<IBulkRequest>({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  productInterest: { type: String, default: '' },
  quantity: { type: String, default: '' },
  orderAmount: { type: Number, default: 0 },
  deliveryDistrict: { type: String, default: '' },
  message: { type: String },
  status: { type: String, enum: ['pending', 'contacted', 'quoted', 'closed'], default: 'pending' },
}, { timestamps: true });
export const BulkRequest = mongoose.model<IBulkRequest>('BulkRequest', bulkRequestSchema);

// ── ContactMessage (Customer Contact Messages with Two-Way Thread) ───
export interface IContactThreadItem {
  _id?: Types.ObjectId;
  sender: 'customer' | 'admin';
  senderName: string;
  message: string;
  createdAt: Date;
}

export interface IContactMessage extends Document {
  user: Types.ObjectId;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  messages: IContactThreadItem[];
  status: 'pending' | 'responded' | 'closed';
  adminReply?: string;
  repliedAt?: Date;
  repliedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const contactThreadItemSchema = new Schema<IContactThreadItem>({
  sender: { type: String, enum: ['customer', 'admin'], required: true },
  senderName: { type: String, required: true },
  message: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const contactMessageSchema = new Schema<IContactMessage>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, default: '' },
  subject: { type: String, default: 'General Enquiry' },
  message: { type: String, required: true },
  messages: { type: [contactThreadItemSchema], default: [] },
  status: { type: String, enum: ['pending', 'responded', 'closed'], default: 'pending' },
  adminReply: { type: String },
  repliedAt: { type: Date },
  repliedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
export const ContactMessage = mongoose.model<IContactMessage>('ContactMessage', contactMessageSchema);


