import 'dotenv/config'; // Shortcut for require('dotenv').config()
import express from 'express';
import cors from 'cors';
import {connectDB,disconnectDB } from './config/db.js'; // Note: .js extension is mandatory in ESM
import routes from './routes/index.js';

const app = express();

// ── DB Connection ──────────────────────────────
connectDB();

// ── Middleware ─────────────────────────────────
// Raw body for Paystack webhook (must come before express.json)
app.use('/api/bookings/webhook/paystack', express.raw({ type: 'application/json' }));

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Routes ─────────────────────────────────────
app.use('/api', routes);

app.get('/test', (req, res) => {
  res.send('Hello from the server!');
});

// ── Health check ───────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'OK', message: 'Hotel Management API is running' }));

// ── 404 Handler ────────────────────────────────
app.use((req, res) => res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` }));

// ── Global Error Handler ───────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.statusCode || 500).json({ success: false, message: err.message || 'Server Error' });
});

// ── Start Server ───────────────────────────────
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`Hotel Management API running on port ${PORT}`);
  console.log(`   Environment : ${process.env.NODE_ENV || 'development'}`);
});

// ── Process Handlers ───────────────────────────

// Handle unhandled promise rejections
process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
  server.close(async () => {
    // Assuming disconnectDB is exported from your db config
    await disconnectDB(); 
    process.exit(1);
  });
});

// Handle uncaught exceptions
process.on("uncaughtException", async (err) => {
  console.error("Uncaught Exception:", err);
  await disconnectDB(); // Ensure DB connection is closed before exiting
  process.exit(1);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down gracefully");
  server.close(() => {
    disconnectDB();
    process.exit(0);
  });
});

export default app;

// prisma migrate dev --name init
