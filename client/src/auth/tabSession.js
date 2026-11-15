// "Closing the website signs you out."
//
// The server's session cookie has no expiry, so the browser drops it when the
// browser is closed. But closing just the DeedTracker tab(s) leaves the
// browser - and the cookie - alive, and some browsers restore session cookies
// on restart. So the client also tracks whether a signed-in DeedTracker tab
// is still open:
//
//  - Each signed-in tab sets a sessionStorage marker (survives reloads of
//    that tab, but not closing it) and answers "anyone signed in?" pings on a
//    BroadcastChannel.
//  - A freshly opened tab without the marker pings the other tabs. If one
//    answers, it joins that session (so opening a second tab doesn't sign
//    the first one out). If none answers, every DeedTracker tab was closed:
//    the old session is revoked server-side and the user must sign in again.

const MARK = "dt_tab_signed_in";
const CHANNEL = "deedtracker-session";
const PING_WAIT_MS = 250;

let channel = null;
let onRemoteLogout = null;

function getChannel() {
  if (channel || typeof BroadcastChannel === "undefined") return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => {
    const msg = e.data || {};
    if (msg.type === "ping" && isMarked()) channel.postMessage({ type: "pong" });
    if (msg.type === "logout") {
      clearMark();
      onRemoteLogout?.();
    }
  };
  return channel;
}

function isMarked() {
  try {
    return sessionStorage.getItem(MARK) === "1";
  } catch {
    return false;
  }
}

function clearMark() {
  try {
    sessionStorage.removeItem(MARK);
  } catch {
    /* storage unavailable - nothing to clear */
  }
}

// Resolves true if this tab is continuing an existing signed-in session
// (reload, or another DeedTracker tab is still open), false if the user
// closed the site and came back.
export function isContinuingSession() {
  if (isMarked()) {
    getChannel();
    return Promise.resolve(true);
  }
  const ch = getChannel();
  if (!ch) return Promise.resolve(false);
  return new Promise((resolve) => {
    let answered = false;
    const listener = (e) => {
      if (e.data?.type === "pong") answered = true;
    };
    ch.addEventListener("message", listener);
    ch.postMessage({ type: "ping" });
    setTimeout(() => {
      ch.removeEventListener("message", listener);
      if (answered) markSignedIn();
      resolve(answered);
    }, PING_WAIT_MS);
  });
}

export function markSignedIn() {
  try {
    sessionStorage.setItem(MARK, "1");
  } catch {
    /* storage unavailable - falls back to cookie-only behaviour */
  }
  getChannel();
}

// Signing out in one tab signs out every open DeedTracker tab.
export function signOutEverywhere() {
  clearMark();
  getChannel()?.postMessage({ type: "logout" });
}

export function clearSignedIn() {
  clearMark();
}

export function setRemoteLogoutHandler(fn) {
  onRemoteLogout = fn;
  getChannel();
}
