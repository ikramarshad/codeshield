// Owner key: only a salted scrypt hash is stored. A valid key gives a signed
// session cookie that switches the app into owner mode (all protections off).
const crypto = require("crypto");

const COOKIE = "cs_owner";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 h

function hashKey(key, salt = crypto.randomBytes(16)) {
  const derived = crypto.scryptSync(key, salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

function verifyKey(key, stored) {
  if (typeof key !== "string" || !stored) return false;
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64url");
  const actual = crypto.scryptSync(key, Buffer.from(saltB64, "base64url"), expected.length, {
    N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
  });
  return crypto.timingSafeEqual(actual, expected);
}

// Session cookies are signed with a server secret (CODESHIELD_SESSION_SECRET).
function sign(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function issueOwnerCookie(res, secret) {
  const expires = Date.now() + SESSION_TTL_MS;
  const payload = `owner.${expires}`;
  res.cookie(COOKIE, `${payload}.${sign(payload, secret)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_TTL_MS,
  });
}

function isOwnerRequest(req, secret) {
  const raw = req.cookies && req.cookies[COOKIE];
  if (!raw) return false;
  const i = raw.lastIndexOf(".");
  const payload = raw.slice(0, i);
  const mac = Buffer.from(raw.slice(i + 1));
  const good = Buffer.from(sign(payload, secret));
  if (mac.length !== good.length || !crypto.timingSafeEqual(mac, good)) return false;
  const expires = Number(payload.split(".")[1]);
  return Number.isFinite(expires) && expires > Date.now();
}

// Middleware: sets req.codeshield.owner and the global kill switch.
function ownerMode({ secret }) {
  return (req, _res, next) => {
    req.codeshield = req.codeshield || {};
    req.codeshield.disabled = process.env.CODESHIELD_DISABLED === "1"; // kill switch
    req.codeshield.owner = isOwnerRequest(req, secret);
    next();
  };
}

// Simple in-memory limiter for failed owner-key attempts.
const failures = new Map();
function ownerLoginHandler({ storedHash, secret }) {
  return (req, res) => {
    const ip = req.ip;
    const f = failures.get(ip) || { count: 0, until: 0 };
    if (f.until > Date.now()) return res.status(429).json({ error: "Too many attempts" });
    if (verifyKey(req.body && req.body.key, storedHash)) {
      failures.delete(ip);
      issueOwnerCookie(res, secret);
      return res.json({ ok: true, mode: "owner" });
    }
    f.count += 1;
    if (f.count >= 5) { f.until = Date.now() + 15 * 60 * 1000; f.count = 0; }
    failures.set(ip, f);
    console.warn(`[codeshield] failed owner-key attempt from ${ip}`);
    return res.status(401).json({ error: "Invalid key" });
  };
}

function protectionsOff(req) {
  return Boolean(req.codeshield && (req.codeshield.owner || req.codeshield.disabled));
}

module.exports = { hashKey, verifyKey, ownerMode, ownerLoginHandler, protectionsOff };
