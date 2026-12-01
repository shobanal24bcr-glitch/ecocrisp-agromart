import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPayment extends Document {
  order: Types.ObjectId;
  orderNumber?: string;
  user?: Types.ObjectId;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  utrNumber?: string;
  amount: number;
  currency: string;
  method?: string;
  status: 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  failureReason?: string;
  rawEvent?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>({
  order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  orderNumber: { type: String, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  customerName: { type: String },
  customerEmail: { type: String },
  customerPhone: { type: String },
  razorpayOrderId: { type: String, index: true },
  razorpayPaymentId: { type: String, unique: true, sparse: true },
  razorpaySignature: { type: String },
  utrNumber: { type: String, index: true, sparse: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  method: { type: String },
  status: { type: String, enum: ['pending', 'processing', 'paid', 'failed', 'cancelled', 'refunded'], default: 'pending' },
  failureReason: { type: String },
  rawEvent: { type: Schema.Types.Mixed },
}, { timestamps: true });

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema);
export default Payment;
