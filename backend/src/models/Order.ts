import mongoose, { Schema, Document, Types } from 'mongoose';

export type OrderStatus = 'placed' | 'confirmed' | 'packed' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'return_requested' | 'return_approved' | 'returned' | 'refunded';
export type PaymentStatus = 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'refunded';
export type PaymentMethod = 'upi' | 'cod' | 'debit_card' | 'credit_card' | 'net_banking' | 'wallet';

export interface IOrderItem {
  product: Types.ObjectId; productName: string; productImage?: string;
  packSize?: string; quantity: number; unitPrice: number; totalPrice: number;
}

export interface IOrderStatusHistory {
  status: OrderStatus; note?: string; updatedBy?: Types.ObjectId; createdAt: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  user: Types.ObjectId;
  status: OrderStatus;
  paymentMethod: PaymentMethod; paymentStatus: PaymentStatus;
  razorpayOrderId?: string; razorpayPaymentId?: string; paymentSignature?: string;
  utrNumber?: string;
  transactionAmount?: number; currency: string; paidAt?: Date;
  refundStatus: 'none' | 'requested' | 'processing' | 'refunded' | 'failed';
  refundAmount?: number; paymentFailureReason?: string;
  deliveryName: string; deliveryPhone: string; deliveryEmail: string;
  deliveryAddress: string; deliveryVillage?: string; deliveryDistrict: string;
  deliveryState: string; deliveryPincode: string;
  subtotal: number; discount: number; deliveryCharge: number; total: number;
  promoCode?: string; trackingId?: string; estimatedDelivery?: Date; notes?: string;
  deliveredAt?: Date;
  deliveryOtp?: string;
  assignedAgent?: Types.ObjectId;
  assignedAgentName?: string;
  assignedAgentPhone?: string;
  returnStatus?: 'none' | 'requested' | 'approved' | 'pickup_assigned' | 'completed' | 'rejected';
  returnReason?: string;
  returnOtp?: string;
  returnRequestedAt?: Date;
  returnApprovedAt?: Date;
  returnPickedUpAt?: Date;
  pickupAgent?: Types.ObjectId;
  pickupAgentName?: string;
  pickupAgentPhone?: string;
  items: IOrderItem[];
  statusHistory: IOrderStatusHistory[];
  createdAt: Date; updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>({
  product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  productImage: { type: String },
  packSize: { type: String },
  quantity: { type: Number, required: true },
  unitPrice: { type: Number, required: true },
  totalPrice: { type: Number, required: true },
}, { _id: false });

const statusHistorySchema = new Schema<IOrderStatusHistory>({
  status: { type: String, required: true },
  note: { type: String },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const orderSchema = new Schema<IOrder>({
  orderNumber: { type: String, required: true, unique: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: {
    type: String,
    enum: ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'return_requested', 'return_approved', 'returned', 'refunded'],
    default: 'placed',
  },
  paymentMethod: { type: String, enum: ['upi', 'cod', 'debit_card', 'credit_card', 'net_banking', 'wallet', 'razorpay', 'online'], required: true },
  paymentStatus: { type: String, enum: ['pending', 'processing', 'paid', 'failed', 'cancelled', 'refunded'], default: 'pending' },
  razorpayOrderId: { type: String, index: true },
  razorpayPaymentId: { type: String, index: true },
  paymentSignature: { type: String },
  utrNumber: { type: String, index: true, sparse: true },
  transactionAmount: { type: Number },
  currency: { type: String, default: 'INR' },
  paidAt: { type: Date },
  refundStatus: { type: String, enum: ['none', 'requested', 'processing', 'refunded', 'failed'], default: 'none' },
  refundAmount: { type: Number },
  paymentFailureReason: { type: String },
  deliveryName: { type: String, required: true },
  deliveryPhone: { type: String, required: true },
  deliveryEmail: { type: String, default: '' },
  deliveryAddress: { type: String, required: true },
  deliveryVillage: { type: String },
  deliveryDistrict: { type: String, required: true },
  deliveryState: { type: String, required: true },
  deliveryPincode: { type: String, required: true },
  subtotal: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  deliveryCharge: { type: Number, default: 0 },
  total: { type: Number, required: true },
  promoCode: { type: String },
  trackingId: { type: String },
  estimatedDelivery: { type: Date },
  deliveredAt: { type: Date },
  deliveryOtp: { type: String },
  assignedAgent: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedAgentName: { type: String },
  assignedAgentPhone: { type: String },
  returnStatus: {
    type: String,
    enum: ['none', 'requested', 'approved', 'pickup_assigned', 'completed', 'rejected'],
    default: 'none',
  },
  returnReason: { type: String },
  returnOtp: { type: String },
  returnRequestedAt: { type: Date },
  returnApprovedAt: { type: Date },
  returnPickedUpAt: { type: Date },
  pickupAgent: { type: Schema.Types.ObjectId, ref: 'User' },
  pickupAgentName: { type: String },
  pickupAgentPhone: { type: String },
  notes: { type: String },
  items: { type: [orderItemSchema], default: [] },
  statusHistory: { type: [statusHistorySchema], default: [] },
}, { timestamps: true });

// Auto-generate a human-friendly order number and 4-digit Delivery OTP
orderSchema.pre('validate', async function (next) {
  if (!this.deliveryOtp) {
    this.deliveryOtp = Math.floor(1000 + Math.random() * 9000).toString();
  }

  if (this.isNew && !this.orderNumber) {
    const year = new Date().getFullYear();
    const prefix = `VT-${year}-`;

    const latestOrder = await mongoose.model<IOrder>('Order').findOne({
      orderNumber: new RegExp(`^${prefix}`),
    }).sort({ orderNumber: -1 }).select('orderNumber').lean();

    let nextSeq = 1001;
    if (latestOrder?.orderNumber) {
      const match = latestOrder.orderNumber.match(/VT-\d{4}-(\d+)/);
      if (match && match[1]) {
        nextSeq = parseInt(match[1], 10) + 1;
      }
    }

    let candidate = `${prefix}${String(nextSeq).padStart(5, '0')}`;
    while (await mongoose.model('Order').exists({ orderNumber: candidate })) {
      nextSeq++;
      candidate = `${prefix}${String(nextSeq).padStart(5, '0')}`;
    }

    this.orderNumber = candidate;
  }
  next();
});

export const Order = mongoose.model<IOrder>('Order', orderSchema);
export default Order;
