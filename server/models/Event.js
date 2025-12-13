import mongoose from 'mongoose';

const ParticipantSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
  roll: { type: String },
  name: { type: String },
  checkedInAt: { type: Date, default: null },
  checkedOutAt: { type: Date, default: null },
  durationMinutes: { type: Number, default: 0 },
  attended: { type: Boolean, default: false },
  coinsAwarded: { type: Number, default: 0 }
  ,
  // EduCoin workflow fields (audit + status)
  coinsPending: { type: Number, default: 0 },
  eduCoinStatus: { type: String, enum: ['not_applicable','pending','confirmed','rejected'], default: 'not_applicable' },
  eduCoinConfirmedAt: { type: Date },
  eduCoinConfirmedBy: { type: String },
  eduCoinRejectedAt: { type: Date },
  eduCoinRejectedBy: { type: String }
}, { _id: false });

const EventSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  type: { type: String, default: '' }, // Hackathon, Seminar, etc.
  department: { type: String, default: '' },
  venue: { type: String, default: '' },
  createdBy: { type: String, default: '' },
  status: { type: String, enum: ['pending','approved','rejected'], default: 'pending' },
  eventDate: { type: Date, default: null },
  startTime: { type: String, default: '' },
  endTime: { type: String, default: '' },
  durationMinutes: { type: Number, default: 0 },
  minAttendanceMinutes: { type: Number, default: 0 },
  rewardCoins: { type: Number, default: 0 },
  participants: { type: [ParticipantSchema], default: [] },
  approvedBy: { type: String, default: '' },
  approvedAt: { type: Date }
}, { timestamps: true });

export default mongoose.model('Event', EventSchema);
