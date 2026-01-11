
import mongoose from 'mongoose';

const EducoinRedemptionSchema = new mongoose.Schema({
  studentId: { type: String, required: true, index: true },
  service: { type: String, enum: ['canteen', 'stationery'], required: true, index: true },
  redeemedAt: { type: Date, default: Date.now, index: true }
});

// Compound index for efficient querying by studentId + service + date range
EducoinRedemptionSchema.index({ studentId: 1, service: 1, redeemedAt: -1 });

const EducoinRedemption = mongoose.model('EducoinRedemption', EducoinRedemptionSchema);
export default EducoinRedemption;