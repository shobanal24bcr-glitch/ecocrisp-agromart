import mongoose, { Schema } from 'mongoose';
const reviewSchema = new Schema({
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: 'Customer' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    order: { type: Schema.Types.ObjectId, ref: 'Order' },
}, { timestamps: true });
// Ensure one review per product per user
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
export const Review = mongoose.model('Review', reviewSchema);
export default Review;
