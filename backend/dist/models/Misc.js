import mongoose, { Schema } from 'mongoose';
const notificationSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['order_update', 'offer', 'community', 'news', 'stock_alert', 'system'], default: 'system' },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: { type: String },
    isRead: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });
export const Notification = mongoose.model('Notification', notificationSchema);
const wishlistSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
wishlistSchema.index({ user: 1, product: 1 }, { unique: true });
export const Wishlist = mongoose.model('Wishlist', wishlistSchema);
const servicePincodeSchema = new Schema({
    pincode: { type: String, required: true, unique: true },
    areaName: { type: String, default: '' },
    district: { type: String, default: '' },
    isServiceable: { type: Boolean, default: true },
    deliveryDays: { type: Number, default: 3 },
});
export const ServicePincode = mongoose.model('ServicePincode', servicePincodeSchema);
const offerSchema = new Schema({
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
export const Offer = mongoose.model('Offer', offerSchema);
const bulkRequestSchema = new Schema({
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
export const BulkRequest = mongoose.model('BulkRequest', bulkRequestSchema);
const contactThreadItemSchema = new Schema({
    sender: { type: String, enum: ['customer', 'admin'], required: true },
    senderName: { type: String, required: true },
    message: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
});
const contactMessageSchema = new Schema({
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
export const ContactMessage = mongoose.model('ContactMessage', contactMessageSchema);
