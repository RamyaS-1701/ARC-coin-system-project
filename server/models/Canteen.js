import mongoose from 'mongoose';

const canteenSchema = new mongoose.Schema({
  // Canteen identification
  id: { type: String, required: true, unique: true, default: 'canteen_main' },
  name: { type: String, default: 'College Canteen' },
  
  // Wallet balance
  walletBalance: { type: Number, default: 0, required: true },
  
  // Transaction tracking
  totalTransactions: { type: Number, default: 0 },
  totalEduCoinsReceived: { type: Number, default: 0 },
  
  // Menu items (optional - for reference)
  menuItems: [{
    itemName: { type: String },
    price: { type: Number },
    available: { type: Boolean, default: true }
  }],
  
  // Metadata
  lastTransactionAt: { type: Date },
  operatingStatus: { type: String, enum: ['open', 'closed'], default: 'open' }
}, { timestamps: true });

const Canteen = mongoose.model('Canteen', canteenSchema);
export default Canteen;
