import mongoose from 'mongoose';

const slotSchema = new mongoose.Schema({
  day: String,
  start: String,
  end: String,
  // removed old `className` field; store department and semester per-slot instead
  department: String,
  // per-slot subject (e.g. Mathematics, Physics)
  subject: String,
  semester: String,
  section: String,
});

const teacherSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String },
  phone: { type: String },
  imageUrl: { type: String },
  subject: { type: String },
  designation: { type: String },
  department: { type: String },
  timetable: { type: [slotSchema], default: [] },
}, { timestamps: true });

// force collection name to 'teacherdetails'
const TeacherDetail = mongoose.model('TeacherDetail', teacherSchema, 'teacherdetails');
export default TeacherDetail;
