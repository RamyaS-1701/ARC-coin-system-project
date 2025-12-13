import mongoose from "mongoose";

const connectDB = async () => {
  try {
    await mongoose.connect("mongodb://127.0.0.1:27017/admin", {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ MongoDB connected successfully!");
  } catch (error) {
    // Log the error but do NOT exit the process. Keeping the server running
    // allows static routes (e.g., /uploads) and non-db endpoints to remain
    // available during development, making debugging easier.
    console.error("❌ MongoDB connection error:", error);
    console.warn('Continuing without DB connection — some routes may fail until MongoDB is available.');
  }
};

export default connectDB;
