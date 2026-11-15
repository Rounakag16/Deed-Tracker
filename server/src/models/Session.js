const mongoose = require("mongoose");

// Server-side login session. The browser only ever holds a random token in
// an HttpOnly cookie; the database stores just its SHA-256 hash, so a leaked
// database dump can't be replayed as live sessions. Deleting a row (logout,
// user removal) revokes that session immediately.
const sessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  createdAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
  // Hard upper bound on the session's life; MongoDB's TTL monitor deletes
  // expired rows automatically. Idle timeout is checked in middleware/auth.js.
  expiresAt: { type: Date, required: true },
  userAgent: { type: String, default: "" },
});

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Session", sessionSchema);
