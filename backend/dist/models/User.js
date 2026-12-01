import mongoose, { Schema } from 'mongoose';
const userSchema = new Schema({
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
export const User = mongoose.model('User', userSchema);
export default User;
