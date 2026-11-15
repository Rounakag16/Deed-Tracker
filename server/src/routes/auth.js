const express = require("express");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { verifyPassword, dummyHash } = require("../utils/password");
const { createSession, destroySession, loadUser, clearedCookie } = require("../middleware/auth");

const router = express.Router();

// Account lockout: this many consecutive wrong passwords locks the account
// for LOCK_MS, regardless of which IP the attempts came from.
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;

// Per-IP throttle (in-memory - fine for a single server instance). Limits
// password guessing spread across many usernames from one address.
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_ATTEMPTS = 20;
const ipAttempts = new Map(); // ip -> { count, resetAt }

function ipLimited(ip) {
  const now = Date.now();
  const entry = ipAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    ipAttempts.set(ip, { count: 1, resetAt: now + IP_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > IP_MAX_ATTEMPTS;
}
// Keep the map from growing forever.
setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of ipAttempts) if (e.resetAt <= now) ipAttempts.delete(ip);
}, IP_WINDOW_MS).unref();

const INVALID = "Invalid username or password";

// POST /api/auth/login  { username, password }
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    if (ipLimited(req.ip)) {
      return res.status(429).json({ error: "Too many sign-in attempts. Try again in 15 minutes." });
    }
    const username = typeof req.body?.username === "string" ? req.body.username.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!username || !password || username.length > 64 || password.length > 200) {
      return res.status(400).json({ error: INVALID });
    }

    const user = await User.findOne({ username });
    if (!user) {
      await verifyPassword(password, await dummyHash()); // equalise timing
      return res.status(401).json({ error: INVALID });
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      return res.status(429).json({ error: "Account temporarily locked after too many failed attempts. Try again later." });
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      const failed = (user.failedLogins || 0) + 1;
      const update = { failedLogins: failed };
      if (failed >= MAX_FAILED) {
        update.failedLogins = 0;
        update.lockUntil = new Date(Date.now() + LOCK_MS);
      }
      await User.updateOne({ _id: user._id }, { $set: update });
      return res.status(401).json({ error: INVALID });
    }

    await User.updateOne(
      { _id: user._id },
      { $set: { failedLogins: 0, lockUntil: null, lastLoginAt: new Date() } }
    );
    // Drop any session this browser already had before issuing a fresh one.
    await destroySession(req, res);
    await createSession(user, req, res);
    res.json({ user: user.toPublic() });
  })
);

// POST /api/auth/logout
router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    await destroySession(req, res);
    res.json({ success: true });
  })
);

// GET /api/auth/me -> { user } or 401
router.get(
  "/me",
  asyncHandler(async (req, res) => {
    const user = await loadUser(req);
    if (!user) {
      res.setHeader("Set-Cookie", clearedCookie());
      return res.status(401).json({ error: "Not signed in" });
    }
    res.json({ user: user.toPublic() });
  })
);

module.exports = router;
