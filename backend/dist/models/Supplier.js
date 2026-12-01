import mongoose, { Schema } from 'mongoose';
const supplierSchema = new Schema({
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
export const Supplier = mongoose.model('Supplier', supplierSchema);
export default Supplier;
