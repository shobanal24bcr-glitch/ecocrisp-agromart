import mongoose, { Schema } from 'mongoose';
const addressSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, default: 'Home' },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    addressLine: { type: String, required: true },
    village: { type: String, default: '' },
    district: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
}, { timestamps: true });
export const Address = mongoose.model('Address', addressSchema);
export default Address;
