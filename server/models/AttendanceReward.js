import mongoose from 'mongoose';

const attendanceRewardSchema = new mongoose.Schema({
  // Identification
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentDetails', required: true, index: true },
  studentRoll: { type: String, required: true, index: true },
  studentName: { type: String, required: true },

  // Attendance details
  attendanceDate: { type: Date, required: true, index: true },
  subject: { type: String, required: true },
  department: { type: String },
  semester: { type: String },
  section: { type: String },
  startTime: { type: String },
  endTime: { type: String },

  // Reward details
  rewardAmount: { type: Number, default: 1, required: true }, // EduCoins awarded (+1)
  attendanceStatus: { type: String, enum: ['Present', 'Absent'], required: true },
  wasRewarded: { type: Boolean, default: false }, // true if student was marked present and coins awarded

  // Blockchain reference
  blockchainTransactionId: { type: String, index: true }, // txID from blockchain block
  blockchainBlockIndex: { type: Number }, // Index in the blockchain
  blockchainHash: { type: String }, // Hash of the blockchain block for verification

  // Balance tracking
  studentBalanceBefore: { type: Number },
  studentBalanceAfter: { type: Number },

  // Metadata
  markedBy: { type: String }, // Teacher ID who marked attendance
  recordedAt: { type: Date, default: Date.now, index: true },
  source: { type: String, default: 'attendance', enum: ['attendance', 'manual_adjustment'] },

  // Audit trail
  meta: { type: Object, default: {} }
}, { timestamps: true });

// Indexes for efficient queries
attendanceRewardSchema.index({ studentRoll: 1, attendanceDate: -1 });
attendanceRewardSchema.index({ studentRoll: 1, wasRewarded: 1 });
attendanceRewardSchema.index({ attendanceDate: 1, wasRewarded: 1 });
attendanceRewardSchema.index({ blockchainTransactionId: 1 });

const AttendanceReward = mongoose.model('AttendanceReward', attendanceRewardSchema);
export default AttendanceReward;
