import mongoose from "mongoose";
import Admin from "../models/Admin.js";

const MONGO_URL = "mongodb://127.0.0.1:27017/admin";

async function addAdmin() {
  await mongoose.connect(MONGO_URL, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });

  const adminId = "admin123";
  const password = "Password";

  const existing = await Admin.findOne({ adminId });
  if (existing) {
    console.log("Admin already exists.");
  } else {
    await Admin.create({ adminId, password });
    console.log("Admin user created.");
  }
  mongoose.disconnect();
}

addAdmin();
