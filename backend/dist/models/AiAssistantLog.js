import mongoose, { Schema } from 'mongoose';
const aiAssistantLogSchema = new Schema({
    admin: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actionType: { type: String, required: true },
    summary: { type: String, required: true },
    targetModel: { type: String },
    targetId: { type: String },
    beforeState: { type: Schema.Types.Mixed },
    afterState: { type: Schema.Types.Mixed },
    undone: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });
export const AiAssistantLog = mongoose.model('AiAssistantLog', aiAssistantLogSchema);
export default AiAssistantLog;
