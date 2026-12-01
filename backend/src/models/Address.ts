import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAddress extends Document {
  user: Types.ObjectId;
  label: string;
  name: string; phone: string;
  addressLine: string; village: string; district: string; state: string; pincode: string;
  isDefault: boolean;
  createdAt: Date; updatedAt: Date;
}

const addressSchema = new Schema<IAddress>({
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

export const Address = mongoose.model<IAddress>('Address', addressSchema);
export default Address;
