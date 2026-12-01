import mongoose, { Schema, Document, Types } from 'mongoose';

// ─────────────────────────────────────────────────────────────────────────
// A3: Analytics & Reports Database (Sales, Revenue, Reports, Logs)
// ─────────────────────────────────────────────────────────────────────────

export type ReportType = 'daily_sales' | 'monthly_revenue' | 'inventory_audit' | 'category_performance' | 'tax_summary';

export interface IAnalyticsReport extends Document {
  reportCode: string;
  reportType: ReportType;
  title: string;
  periodStart: Date;
  periodEnd: Date;
  totalOrders: number;
  totalGrossSales: number;
  totalNetRevenue: number;
  totalDeliveryCharges: number;
  totalDiscounts: number;
  topSellingCategory?: string;
  topSellingProduct?: string;
  metrics: Record<string, unknown>;
  generatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const analyticsReportSchema = new Schema<IAnalyticsReport>({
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

export const AnalyticsReport = mongoose.model<IAnalyticsReport>('AnalyticsReport', analyticsReportSchema);
export default AnalyticsReport;
