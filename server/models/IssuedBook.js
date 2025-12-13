import mongoose from 'mongoose';

const IssuedBookSchema = new mongoose.Schema({
  studentId: { type: String, required: true },
  // canonical roll value copied from student record at issue time
  studentRoll: { type: String, default: '' },
  studentName: { type: String, default: '' },
  department: { type: String, default: '' },
  semester: { type: String, default: '' },
  section: { type: String, default: '' },
  bookId: { type: String, required: true },
  bookTitle: { type: String, default: '' },
  issueDate: { type: Date, required: true },
  // returnDate is the due date assigned during issue
  returnDate: { type: Date },
  // actualReturnDate captures when the book was actually returned
  actualReturnDate: { type: Date },
  issuedBy: { type: String, default: '' }, // librarian id or name
  edcoins: { type: Number, default: 0 },
  returned: { type: Boolean, default: false },
}, { timestamps: true, collection: 'IssueBooks' });

const IssuedBook = mongoose.models.IssuedBook || mongoose.model('IssuedBook', IssuedBookSchema);
export default IssuedBook;
