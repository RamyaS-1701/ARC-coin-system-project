import mongoose from 'mongoose';

const BlockSchema = new mongoose.Schema({
  transactionId: { type: String, required: true, unique: true },
  studentId: { type: String, required: false },
  teacherId: { type: String, required: false },
  type: { type: String, required: true }, // earn|spend|credit|deduct|request|rejected
  amount: { type: Number, required: true, default: 0 },
  timestamp: { type: Date, required: true, default: Date.now },
  previousHash: { type: String, required: false },
  currentHash: { type: String, required: true },
  merkleRoot: { type: String, required: false },
  // keep raw payload for auditing (not modifiable in app logic)
  payload: { type: mongoose.Schema.Types.Mixed }
}, { timestamps: true });

export default mongoose.model('Block', BlockSchema);
