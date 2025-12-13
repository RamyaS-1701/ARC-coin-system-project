import mongoose from 'mongoose';

const EducoinRequestSchema = new mongoose.Schema({
  studentId: { type: String }, // store either ObjectId string or roll
  studentName: { type: String },
  teacherId: { type: String },
  eventId: { type: String },
  eventName: { type: String },
  educoinAmount: { type: Number, default: 0 },
  requestTime: { type: Date, default: Date.now },
  status: { type: String, enum: ['Pending','Confirmed','Rejected'], default: 'Pending' },
}, { timestamps: true });

const EducoinRequest = mongoose.model('EducoinRequest', EducoinRequestSchema);
export default EducoinRequest;
