import mongoose, { Schema, Document, Types } from 'mongoose';

// ─────────────────────────────────────────────────────────────────────────
// D5: AI Plant Doctor Database (Queries, Images, Results, History)
// ─────────────────────────────────────────────────────────────────────────

export interface IAiPlantDoctor extends Document {
  user?: Types.ObjectId;
  queryType: 'image_diagnosis' | 'text_query';
  queryText?: string;
  imageMime?: string;
  plantName?: string;
  diseaseDetected?: string;
  severity?: 'mild' | 'moderate' | 'severe' | 'none';
  confidenceScore?: number;
  treatmentSummary?: string;
  organicRemedies?: string[];
  recommendedProducts?: {
    name: string;
    reason?: string;
  }[];
  replyText?: string;
  language?: string;
  createdAt: Date;
}

const aiPlantDoctorSchema = new Schema<IAiPlantDoctor>({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  queryType: { type: String, enum: ['image_diagnosis', 'text_query'], required: true },
  queryText: { type: String },
  imageMime: { type: String },
  plantName: { type: String },
  diseaseDetected: { type: String },
  severity: { type: String, enum: ['mild', 'moderate', 'severe', 'none'] },
  confidenceScore: { type: Number },
  treatmentSummary: { type: String },
  organicRemedies: { type: [String], default: [] },
  recommendedProducts: [{
    name: { type: String },
    reason: { type: String },
  }],
  replyText: { type: String },
  language: { type: String, default: 'ta' },
}, { timestamps: { createdAt: true, updatedAt: false } });

export const AiPlantDoctor = mongoose.model<IAiPlantDoctor>('AiPlantDoctor', aiPlantDoctorSchema);
export default AiPlantDoctor;
