import mongoose, { Schema } from 'mongoose';
const bankTransactionSchema = new Schema({
    utr: { type: String, required: true, unique: true, index: true },
    amount: { type: Number, required: true },
    merchantUpiId: { type: String, required: true, index: true },
    payeeName: { type: String },
    senderVpa: { type: String },
    senderName: { type: String },
    orderNumber: { type: String, index: true },
    orderId: { type: String },
    status: { type: String, enum: ['SUCCESS', 'PENDING', 'FAILED'], default: 'SUCCESS' },
    source: { type: String, default: 'bank_sms' },
    rawText: { type: String },
    usedForOrder: { type: Schema.Types.ObjectId, ref: 'Order', sparse: true },
    verifiedAt: { type: Date, default: Date.now },
}, { timestamps: true });
export const BankTransaction = mongoose.model('BankTransaction', bankTransactionSchema);
export default BankTransaction;
