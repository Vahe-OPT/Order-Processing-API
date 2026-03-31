import "dotenv/config";
import express from "express";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import connectDB from "./config/db.js";
import logger from "./config/logger.js";
import authRoutes from "./routes/auth.js";
import productRoutes from "./routes/products.js";
import orderRoutes from "./routes/orders.js";

const PORT = process.env.PORT || 8000;

const app = express();

// General limiter — configurable via RATE_LIMIT_MAX (default 100) but i changed for testing 500
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  message: { message: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict limiter — 10 requests per IP per 15 minutes on auth routes (brute force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many auth attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limit JSON payload size to prevent large payload DoS attacks
app.use(express.json({ limit: "10kb" }));
app.use(morgan("dev", { stream: { write: (msg) => logger.info(msg.trim()) } }));
app.use(globalLimiter);

app.use("/auth", authLimiter, authRoutes);
app.use("/products", productRoutes);
app.use("/orders", orderRoutes);

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((err, _req, res, _next) => {
  logger.error(err.stack);
  res.status(500).json({ message: "Internal server error" });
});

connectDB()
  .then(() => {
    app.listen(PORT, () => logger.info(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    logger.error(`Failed to start server: ${err.message}`);
    process.exit(1);
  });
