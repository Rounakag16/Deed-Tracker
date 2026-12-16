require("dotenv").config();
const express = require("express");
const { connectDB } = require("./utils/db");
const { requireAuth, requireAppHeader } = require("./middleware/auth");
const { bootstrapAdmin } = require("./utils/bootstrapAdmin");

const workspacesRouter = require("./routes/workspaces");
const deedsRouter = require("./routes/deeds");
const relationshipsRouter = require("./routes/relationships");
const searchRouter = require("./routes/search");
const exportRouter = require("./routes/export");
const authRouter = require("./routes/auth");
const path = require("path");

const app = express();
app.disable("x-powered-by");
// Behind Render's (or any) HTTPS proxy: trust the first hop so req.ip and
// req.secure reflect the real client (used by login rate-limiting).
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

// Security headers on every response. The app is served same-origin (Vite
// proxies /api in dev, Express serves client/dist in production), so the
// old wide-open cors() is gone - other sites can no longer call the API.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self'",
      // print.js / posterPrint.js write <style> blocks into print windows
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ")
  );
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (req.path.startsWith("/api")) res.setHeader("Cache-Control", "no-store");
  next();
});

app.use(express.json({ limit: "5mb" }));
app.use("/api", requireAppHeader);

// Public API: sign-in/out and health check only.
app.use("/api/auth", authRouter);
app.get("/api/health", (req, res) => res.json({ ok: true }));

// Everything else requires a signed-in, authorised user. Applied once here
// rather than per-router: mounting it on each router made nested paths
// (/api/workspaces/:id/deeds) run the session lookup twice per request.
app.use("/api", requireAuth);
app.use("/api/workspaces/:workspaceId/deeds", deedsRouter);
app.use("/api/workspaces/:workspaceId/relationships", relationshipsRouter);
app.use("/api/workspaces/:workspaceId/export", exportRouter);
app.use("/api/workspaces", workspacesRouter);
app.use("/api/search", searchRouter);
app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

// Serve static frontend build from client/dist if present
const clientDistPath = path.join(__dirname, "../../client/dist");
app.use(express.static(clientDistPath));

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(clientDistPath, "index.html"), (err) => {
    if (err) next();
  });
});

// Generic error handler so a thrown error doesn't crash the process.
// Mongoose validation/cast errors are the user's fault (bad input), not a
// server fault - surface those as 400s with a readable message instead of
// a generic 500.
app.use((err, req, res, next) => {
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join("; ") });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ error: `Invalid ${err.path}: '${err.value}'` });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: "That already exists (duplicate)" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON body" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request is too large" });
  }
  console.error(err);
  // Don't leak internal error text (DB host names, stack details) in production.
  const message = process.env.NODE_ENV === "production" ? "Internal server error" : err.message;
  res.status(500).json({ error: message || "Internal server error" });
});

const PORT = process.env.PORT || 4000;

connectDB()
  .then(bootstrapAdmin)
  .then(() => {
    const server = app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
    server.on("error", (err) => {
      console.error(
        err.code === "EADDRINUSE"
          ? `Port ${PORT} is already in use. Stop the other process or set PORT in server/.env.`
          : `Server failed to start: ${err.message}`
      );
      process.exit(1);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  });
