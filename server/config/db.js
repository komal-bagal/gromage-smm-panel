const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI?.trim();
    if (!mongoUri) {
      throw new Error("MONGO_URI environment variable is not set");
    }

    const connectOptions = mongoUri.startsWith("mongodb+srv://")
      ? {}
      : { family: 4 };

    await mongoose.connect(mongoUri, connectOptions);

    console.log(
      `✅ MongoDB Connected (${mongoose.connection.name || "default"})`
    );
  } catch (err) {
    console.error("MongoDB Connection Error:", err.message);
    process.exit(1);
  }
};

module.exports = connectDB;