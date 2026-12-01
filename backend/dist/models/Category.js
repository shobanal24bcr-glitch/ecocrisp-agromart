import mongoose, { Schema } from 'mongoose';
const categorySchema = new Schema({
    name: { type: String, required: true },
    nameTa: { type: String, default: '' },
    description: { type: String, default: '' },
    descTa: { type: String, default: '' },
    icon: { type: String, default: 'Leaf' },
    colorClass: { type: String, default: 'bg-green-50 text-green-700 border-green-200' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
}, { timestamps: true });
export const Category = mongoose.model('Category', categorySchema);
export default Category;
