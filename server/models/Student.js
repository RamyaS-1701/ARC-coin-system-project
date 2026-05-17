import mongoose from "mongoose";

const studentSchema = new mongoose.Schema({
  // Basic Student Info
  name: { type: String, required: true },
  roll: { type: String, required: true, unique: true, index: true },
  dept: { type: String, required: true },
  section: { type: String },
  sem: { type: String },
  
  // Contact Info
  email: { type: String },
  phone: { type: String },
  dob: { type: Date },
  
  // Photo
  imageUrl: { type: String },
  
  // Academic Info
  internalMarks: { type: Object, default: {} },
  
  // Authentication
  password: { type: String },
  
  // Parent/Guardian Details (Added for Admission Form)
  parentName: { type: String },
  parentEmail: { type: String },
  parentPhone: { type: String },
  
  // EduCoins & Rewards
  coins: { type: Number, default: 50 },
  totalCoinsEarned: { type: Number, default: 0 },
  totalCoinsSpent: { type: Number, default: 0 },
  wallet_balance: { type: Number, default: 0, index: true }, // EduCoins from parent deposit
  
  // Admission Info
  admissionDate: { type: Date, default: Date.now },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['active', 'inactive', 'graduated'], default: 'active' },
  
  // Attendance & Performance
  attendanceCount: { type: Number, default: 0 },
  lastAttendanceDate: { type: Date },
  
  // System Info
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  updatedBy: { type: String },
});

// Indexes for fast queries
studentSchema.index({ roll: 1 });
studentSchema.index({ dept: 1 });
studentSchema.index({ parentPhone: 1 });
studentSchema.index({ admissionDate: 1 });

const Student = mongoose.model("StudentDetails", studentSchema);
export default Student;
