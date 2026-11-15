const crypto = require("crypto");
const Session = require("../models/Session");
const User = require("../models/User");

const COOKIE_NAME = "dt_session";
// Signed out after this long with no API activity...
const IDLE_TIMEOUT_MS = 60 * 60 * 1000; // 1 hour
// ...and never allowed to live longer than this, however active.
const ABSOLUTE_TIMEOUT_MS = 12 * 60 * 60 * 1000; // 12 hours
// Only write lastSeenAt back occasionally, not on every request.
const TOUCH_INTERVAL_MS = 60 * 1000;

const isProduction = () => process.env.NODE_ENV === "production";

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

// No Expires/Max-Age => a *session cookie*: the browser discards it when it
// is closed, so the user has to sign in again. (The client additionally
// signs out when the last DeedTracker tab is closed - see client/src/auth.)
// HttpOnly: not readable from JavaScript. SameSite=Strict: never sent on
// cross-site requests (CSRF). Secure: HTTPS-only in production.
function sessionCookie(token) {
  const parts = [`${COOKIE_NAME}=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "SameSite=Strict"];
  if (isProduction()) parts.push("Secure");
  return parts.join("; ");
}

function clearedCookie() {
  const parts = [`${COOKIE_NAME}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
  if (isProduction()) parts.push("Secure");
  return parts.join("; ");
}

async function createSession(user, req, res) {
  const token = crypto.randomBytes(32).toString("base64url");
  await Session.create({
    tokenHash: hashToken(token),
    userId: user._id,
    expiresAt: new Date(Date.now() + ABSOLUTE_TIMEOUT_MS),
    userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
  });
  res.setHeader("Set-Cookie", sessionCookie(token));
}

async function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
  res.setHeader("Set-Cookie", clearedCookie());
}

// Resolves the current user from the session cookie, or null. Expired/idle
// sessions are deleted on sight.
async function loadUser(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!token || token.length > 200) return null;
  const session = await Session.findOne({ tokenHash: hashToken(token) });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now || now - session.lastSeenAt.getTime() > IDLE_TIMEOUT_MS) {
    await Session.deleteOne({ _id: session._id });
    return null;
  }
  const user = await User.findById(session.userId);
  if (!user) {
    await Session.deleteOne({ _id: session._id });
    return null;
  }
  if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    await Session.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date(now) } });
  }
  return user;
}

// Gate for every data route. 401 (not a redirect) - the SPA handles it by
// returning to the sign-in screen.
function requireAuth(req, res, next) {
  loadUser(req)
    .then((user) => {
      if (!user) {
        res.setHeader("Set-Cookie", clearedCookie());
        return res.status(401).json({ error: "Please sign in" });
      }
      req.user = user;
      next();
    })
    .catch(next);
}

// Defence in depth on top of SameSite=Strict: state-changing API requests
// must carry a custom header. Browsers can't add custom headers to a
// cross-site form post, and a cross-origin fetch that tries to is blocked by
// CORS preflight (the server no longer allows cross-origin requests).
function requireAppHeader(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.get("X-Requested-With") !== "DeedTracker") {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
}

module.exports = {
  COOKIE_NAME,
  IDLE_TIMEOUT_MS,
  ABSOLUTE_TIMEOUT_MS,
  parseCookies,
  hashToken,
  sessionCookie,
  clearedCookie,
  createSession,
  destroySession,
  loadUser,
  requireAuth,
  requireAppHeader,
};
