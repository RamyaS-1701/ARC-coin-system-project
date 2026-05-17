import mongoose from 'mongoose';

const ParentDepositSchema = new mongoose.Schema({
  // Core identifiers
  transactionId: { 
    type: String, 
    required: true, 
    unique: true, 
    index: true,
    default: () => `PDEP-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  },
  studentId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'StudentDetails', 
    required: true,
    index: true
  },
  studentRoll: { 
    type: String, 
    required: true, 
    index: true 
  },
  
  // Deposit details
  amount_in_inr: { 
    type: Number, 
    required: true,
    min: 0,
    validate: {
      validator: function(v) { return v >= 0; },
      message: 'Amount in INR must be greater than or equal to 0'
    }
  },
  
  // Conversion details
  conversion_rate: { 
    type: Number, 
    required: true,
    default: 1 // 1 INR = 1 EduCoin
  },
  educoins_added: { 
    type: Number, 
    required: true
  },
  
  // Wallet state
  wallet_balance_after: { 
    type: Number,
    required: true
  },
  
  // Transaction metadata
  transaction_type: { 
    type: String, 
    enum: ['credit'],
    default: 'credit'
  },
  status: { 
    type: String, 
    enum: ['pending', 'completed', 'failed', 'reversed'],
    default: 'completed'
  },
  description: { 
    type: String, 
    default: 'Parent deposit for EduCoins'
  },
  
  // Audit trail
  added_by: { 
    type: String,
    required: true // Admin who created this deposit
  },
  timestamp: { 
    type: Date, 
    default: Date.now,
    index: true 
  },
  
  // Additional metadata
  notes: { type: String, default: '' },
  meta: { type: Object, default: {} }
  
}, { timestamps: true });

// Indexes for fast queries
ParentDepositSchema.index({ studentId: 1, timestamp: -1 });
ParentDepositSchema.index({ studentRoll: 1, timestamp: -1 });
ParentDepositSchema.index({ added_by: 1, timestamp: -1 });
ParentDepositSchema.index({ status: 1, timestamp: -1 });

const ParentDeposit = mongoose.model('ParentDeposit', ParentDepositSchema);
export default ParentDeposit;
