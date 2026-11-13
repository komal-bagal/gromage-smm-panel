const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, ".env")
});

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    console.log("✅ MongoDB connection established.");

    // Start cron jobs
    require("./cron/couponCleanup");
    require("./cron/providerStatusSync");

    // Start background workers
    require("./workers/dripFeedWorker");
    require("./workers/providerStatusWorker");

    // Start Express server
    const server = app.listen(PORT, () => {
      console.log(
        `🚀 Server is running on http://localhost:${PORT}`
      );
    });

    server.on("error", (error) => {
      console.error("❌ HTTP Server Error:", error.message);
      process.exit(1);
    });
  } catch (error) {
    console.error(
      "❌ Server startup failed:",
      error.message
    );

    process.exit(1);
  }
};

startServer();