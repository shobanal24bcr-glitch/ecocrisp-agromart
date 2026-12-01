import mongoose, { Schema, Document, Types } from 'mongoose';

// ─────────────────────────────────────────────────────────────────────────
// Every action the Admin AI Assistant takes (create/update/delete/etc.) is
// logged here — who did it, what happened, and (for destructive/updating
// actions) a snapshot of the affected document *before* the change, so an
// admin can undo it later from the assistant's chat history.
// ─────────────────────────────────────────────────────────────────────────

export type AiActionType =
  | 'create_product' | 'update_product' | 'delete_product'
  | 'update_stock' | 'bulk_update_prices'
  | 'create_category' | 'update_category' | 'delete_category' | 'reorder_categories' | 'assign_product_category'
  | 'create_offer' | 'delete_offer' | 'update_offer'
  | 'publish_news' | 'update_news' | 'delete_news'
  | 'bulk_upload'
  | 'sales_report'
  | 'update_order_status' | 'cancel_order' | 'refund_order'
  | 'send_customer_notification'
  | 'accept_bulk_request' | 'reject_bulk_request' | 'contact_bulk_request'
  | 'update_contact_info';

export interface IAiAssistantLog extends Document {
  admin: Types.ObjectId;
  actionType: AiActionType;
  summary: string;              // human-readable, shown in chat history
  targetModel?: string;         // e.g. "Product"
  targetId?: string;
  beforeState?: unknown;        // snapshot for undo (update/delete only)
  afterState?: unknown;
  undone: boolean;
  createdAt: Date;
}

const aiAssistantLogSchema = new Schema<IAiAssistantLog>({
  admin: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  actionType: { type: String, required: true },
  summary: { type: String, required: true },
  targetModel: { type: String },
  targetId: { type: String },
  beforeState: { type: Schema.Types.Mixed },
  afterState: { type: Schema.Types.Mixed },
  undone: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });

export const AiAssistantLog = mongoose.model<IAiAssistantLog>('AiAssistantLog', aiAssistantLogSchema);
export default AiAssistantLog;
