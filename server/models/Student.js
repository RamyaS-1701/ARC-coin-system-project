import mongoose from "mongoose";

const studentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  roll: { type: String, required: true },
  dept: { type: String, required: true },
  section: { type: String },
  sem: { type: String, required: true },
  // URL to student photo (can be a server uploads path like /uploads/xxx or a bundled asset URL)
  imageUrl: { type: String },
  // store per-subject internal marks as an object: { "SubjectName": 12 }
  internalMarks: { type: Object, default: {} },
  // Optional credentials for student login
  password: { type: String },
  email: { type: String, required: true },
  coins: { type: Number, default: 50 },
});

const Student = mongoose.model("StudentDetails", studentSchema);
export default Student;
