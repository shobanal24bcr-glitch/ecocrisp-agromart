import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  email?: string;
  passwordHash: string;
  name: string;
  phone: string;
  role: 'customer' | 'admin' | 'manager' | 'delivery_agent';
  language: 'en' | 'ta';
  notifyEmail: boolean;
  notifySms: boolean;
  hasCompletedFirstLoginOtp?: boolean;
  firstLoginOtp?: string;
  firstLoginOtpExpires?: Date;
  isDeleted?: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>({
  email: { type: String, sparse: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  name: { type: String, required: true },
  phone: { type: String, required: false, index: true },
  role: { type: String, enum: ['customer', 'admin', 'manager', 'delivery_agent'], default: 'customer' },
  language: { type: String, enum: ['en', 'ta'], default: 'en' },
  notifyEmail: { type: Boolean, default: false },
  notifySms: { type: Boolean, default: true },
  hasCompletedFirstLoginOtp: { type: Boolean, default: false },
  firstLoginOtp: { type: String },
  firstLoginOtpExpires: { type: Date },
  isDeleted: { type: Boolean, default: false, index: true },
  deletedAt: { type: Date },
}, { timestamps: true });

// Never leak the password hash to API responses.
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  return obj;
};

export const User = mongoose.model<IUser>('User', userSchema);
export default User;
