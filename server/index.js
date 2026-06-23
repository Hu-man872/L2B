// ────────────────────────────────────────────────────────────
// Love2Bag Operations System — Express Server
// ────────────────────────────────────────────────────────────

require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { apiLimiter, authLimiter } = require("./middleware/rateLimiter");
const errorHandler = require("./middleware/errorHandler");

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 3000;

// ── Security headers ────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        frameSrc: ["'self'", "blob:"],
      },
    },
  })
);

// ── CORS ────────────────────────────────────────────────────
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);

// ── Body parsers ────────────────────────────────────────────
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

// ── Rate limiting ───────────────────────────────────────────
app.use("/api/auth", authLimiter);
app.use("/api", apiLimiter);

// ── Attach Prisma to requests ───────────────────────────────
app.use((req, _res, next) => {
  req.prisma = prisma;
  next();
});

// ── API Routes ──────────────────────────────────────────────
app.use("/api/auth", require("./routes/auth.routes"));
app.use("/api/dashboard", require("./routes/dashboard.routes"));
app.use("/api/sales-orders", require("./routes/salesOrder.routes"));
app.use("/api/purchase-orders", require("./routes/purchaseOrder.routes"));
app.use("/api/customers", require("./routes/customer.routes"));
app.use("/api/vendors", require("./routes/vendor.routes"));
app.use("/api/skus", require("./routes/sku.routes"));
app.use("/api/invoices", require("./routes/invoice.routes"));
app.use("/api/pos-invoices", require("./routes/posInvoice.routes"));
app.use("/api/payments", require("./routes/payment.routes"));
app.use("/api/cancellations", require("./routes/cancellation.routes"));
app.use("/api/ledger", require("./routes/ledger.routes"));
app.use("/api/barcodes", require("./routes/barcode.routes"));
app.use("/api/whatsapp", require("./routes/whatsapp.routes"));
app.use("/api/users", require("./routes/user.routes"));
app.use("/api/buffer-match", require("./routes/bufferMatch.routes"));

// ── Serve frontend (static files) ───────────────────────────
app.use(express.static(path.join(__dirname, "..", "public")));

// Catch-all: serve index.html for SPA routing
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

// ── Error handler ───────────────────────────────────────────
app.use(errorHandler);

// ── Start server ────────────────────────────────────────────
async function start() {
  try {
    await prisma.$connect();
    console.log("✓ Connected to PostgreSQL");

    app.listen(PORT, () => {
      console.log(`✓ Server running on http://localhost:${PORT}`);
      console.log(`  Environment: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error("✗ Failed to start server:", error.message);
    process.exit(1);
  }
}

start();

// Graceful shutdown
process.on("SIGTERM", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

module.exports = app;
