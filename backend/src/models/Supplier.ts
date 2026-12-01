import mongoose, { Schema, Document, Types } from 'mongoose';

// ─────────────────────────────────────────────────────────────────────────
// A2: Inventory Database — Suppliers Component (Stock, Categories, Suppliers)
// ─────────────────────────────────────────────────────────────────────────

export interface ISupplier extends Document {
  supplierCode: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  district: string;
  state: string;
  suppliedCategories: string[];
  gstNumber?: string;
  leadTimeDays: number;
  rating: number;
  isActive: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<ISupplier>({
  supplierCode: { type: String, required: true, unique: true, uppercase: true },
  name: { type: String, required: true },
  contactPerson: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  district: { type: String, required: true },
  state: { type: String, default: 'Tamil Nadu' },
  suppliedCategories: { type: [String], default: [] },
  gstNumber: { type: String },
  leadTimeDays: { type: Number, default: 3 },
  rating: { type: Number, default: 4.8 },
  isActive: { type: Boolean, default: true },
  notes: { type: String },
}, { timestamps: true });

export const Supplier = mongoose.model<ISupplier>('Supplier', supplierSchema);
export default Supplier;
