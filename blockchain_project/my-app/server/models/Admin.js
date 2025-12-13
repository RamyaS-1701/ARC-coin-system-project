import mongoose from "mongoose";

const adminSchema = new mongoose.Schema({
  adminId: { type: String, required: true },
  password: { type: String, required: true }
});

const Admin = mongoose.model("AdminLogin", adminSchema, "adminlogin");
export default Admin;
