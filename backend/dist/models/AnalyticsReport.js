import mongoose, { Schema } from 'mongoose';
const analyticsReportSchema = new Schema({
    reportCode: { type: String, required: true, unique: true },
    reportType: {
        type: String,
        enum: ['daily_sales', 'monthly_revenue', 'inventory_audit', 'category_performance', 'tax_summary'],
        required: true,
    },
    title: { type: String, required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    totalOrders: { type: Number, default: 0 },
    totalGrossSales: { type: Number, default: 0 },
    totalNetRevenue: { type: Number, default: 0 },
    totalDeliveryCharges: { type: Number, default: 0 },
    totalDiscounts: { type: Number, default: 0 },
    topSellingCategory: { type: String },
    topSellingProduct: { type: String },
    metrics: { type: Schema.Types.Mixed, default: {} },
    generatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
export const AnalyticsReport = mongoose.model('AnalyticsReport', analyticsReportSchema);
export default AnalyticsReport;
