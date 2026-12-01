import mongoose, { Schema } from 'mongoose';
const aiPlantDoctorSchema = new Schema({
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
export const AiPlantDoctor = mongoose.model('AiPlantDoctor', aiPlantDoctorSchema);
export default AiPlantDoctor;
