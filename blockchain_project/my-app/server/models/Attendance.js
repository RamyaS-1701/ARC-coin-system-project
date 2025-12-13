import mongoose from 'mongoose';

const attendanceItemSchema = new mongoose.Schema({
  roll: { type: String, required: true },
  name: { type: String, required: true },
  email: { type: String, required: false },
  status: { type: String, enum: ['Present', 'Absent'], required: true }
}, { _id: false });

const attendanceSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  department: { type: String, required: false },
  semester: { type: String, required: false },
  section: { type: String, required: false },
  subject: { type: String, required: false },
  startTime: { type: String, required: false },
  endTime: { type: String, required: false },
  markedBy: { type: String, required: true }, // teacher id or name
  attendanceList: { type: [attendanceItemSchema], default: [] }
}, { timestamps: true, collection: 'attendance' });

// ensure model uses the 'attendance' collection in the admin DB
const Attendance = mongoose.model('Attendance', attendanceSchema);
export default Attendance;
