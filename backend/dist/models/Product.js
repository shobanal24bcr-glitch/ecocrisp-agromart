import mongoose, { Schema } from 'mongoose';
const productImageSchema = new Schema({
    url: { type: String, required: true },
    altText: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
    isPrimary: { type: Boolean, default: false },
}, { _id: false });
const productSchema = new Schema({
    category: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    name: { type: String, required: true },
    nameTa: { type: String, default: '' },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '' },
    descriptionTa: { type: String, default: '' },
    benefits: { type: String, default: '' },
    benefitsTa: { type: String, default: '' },
    usageGuidelines: { type: String, default: '' },
    usageTa: { type: String, default: '' },
    dosage: { type: String, default: '' },
    safetyInfo: { type: String, default: '' },
    safetyTa: { type: String, default: '' },
    packSize: { type: String, default: '' },
    manufacturer: { type: String, default: '' },
    mfgDate: { type: Date },
    expDate: { type: Date },
    price: { type: Number, required: true, default: 0 },
    mrp: { type: Number, required: true, default: 0 },
    stock: { type: Number, default: 0 },
    lowStockAlert: { type: Number, default: 50 },
    badge: { type: String, default: '' },
    suitableCrops: { type: [String], default: [] },
    images: { type: [productImageSchema], default: [] },
    rating: { type: Number, default: 0 },
    reviewsCount: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
productSchema.index({ name: 'text', description: 'text' });
export const Product = mongoose.model('Product', productSchema);
export default Product;
