import mongoose, { Schema, Document } from 'mongoose';

export interface ICategory extends Document {
  name: string; nameTa: string;
  description: string; descTa: string;
  icon: string; colorClass: string;
  sortOrder: number; isActive: boolean;
  isDeleted?: boolean;
  deletedAt?: Date;
  createdAt: Date; updatedAt: Date;
}

const categorySchema = new Schema<ICategory>({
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

export const Category = mongoose.model<ICategory>('Category', categorySchema);
export default Category;
