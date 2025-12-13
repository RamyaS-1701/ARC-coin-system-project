import mongoose from 'mongoose';

const TransactionSchema = new mongoose.Schema({
  // Core transaction identifiers
  txID: { type: String, required: true, unique: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentDetails', required: true },
  studentRoll: { type: String, required: true, index: true },
  
  // Item details
  items: [{
    itemName: { type: String, required: true },
    quantity: { type: Number, required: true },
    price: { type: Number, required: true }
  }],
  
  // Amount fields - single unified amount for debit/credit
  amount: { type: Number, required: true },      // Main transaction amount
  debitAmount: { type: Number, required: true },  // What student paid (debited)
  creditAmount: { type: Number, required: true }, // What canteen received (credited)
  
  // Wallet state after transaction
  studentBalanceAfter: { type: Number },          // Student's coins remaining
  canteenBalanceAfter: { type: Number },          // Canteen's total balance
  
  // Transaction metadata
  description: { type: String, default: 'Canteen purchase' },
  timestamp: { type: Date, default: Date.now, index: true },
  status: { type: String, enum: ['pending', 'completed', 'failed'], default: 'completed' },
  
  // Source information
  createdBy: { type: String, default: 'canteen' },  // Who initiated (canteen, system, etc)
  
  // Audit trail
  meta: { type: Object, default: {} }
}, { timestamps: true });

// Indexes for fast queries
TransactionSchema.index({ studentRoll: 1, timestamp: -1 });
TransactionSchema.index({ createdBy: 1, timestamp: -1 });

const Transaction = mongoose.model('Transaction', TransactionSchema);
export default Transaction;
