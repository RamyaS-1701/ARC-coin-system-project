import mongoose from 'mongoose';

const BookSchema = new mongoose.Schema({
  id: { type: String, index: true }, // optional external id / ISBN
  title: { type: String, required: true },
  author: { type: String, required: true },
  category: { type: String, default: 'General' },
  publisher: { type: String, default: '' },
  count: { type: Number, default: 0 },
  dueCost: { type: Number, default: 0 },
  addedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const Book = mongoose.models.Book || mongoose.model('Book', BookSchema);
export default Book;
