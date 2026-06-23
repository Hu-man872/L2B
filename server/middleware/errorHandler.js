// ── Centralized Error Handler ────────────────────────────────
function errorHandler(err, _req, res, _next) {
  console.error("[Error]", err.message);

  // Prisma known errors
  if (err.code === "P2002") {
    return res.status(409).json({ error: "A record with that unique value already exists." });
  }
  if (err.code === "P2025") {
    return res.status(404).json({ error: "Record not found." });
  }

  // Validation errors from express-validator
  if (err.type === "validation") {
    return res.status(400).json({ error: err.message, details: err.details });
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({ error: "Invalid token." });
  }
  if (err.name === "TokenExpiredError") {
    return res.status(401).json({ error: "Token expired." });
  }

  // Default
  const status = err.status || 500;
  const message = process.env.NODE_ENV === "production"
    ? "Internal server error."
    : err.message;

  res.status(status).json({ error: message });
}

module.exports = errorHandler;
