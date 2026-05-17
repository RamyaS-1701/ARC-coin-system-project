import mongoose from "mongoose";

const parentSchema = new mongoose.Schema({
  parentId: { type: String, unique: true, sparse: true }, // Auto-generated from student roll
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  studentRoll: { type: String, required: true },
  name: { type: String, required: true },
  email: { type: String },
  phone: { type: String },
  relationship: { type: String, default: 'Parent' }, // Parent, Guardian, etc.
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Index for faster lookups
parentSchema.index({ studentId: 1 });
parentSchema.index({ studentRoll: 1 });
parentSchema.index({ email: 1 });

const Parent = mongoose.model("Parent", parentSchema, "parents");
export default Parent;
