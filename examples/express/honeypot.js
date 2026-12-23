// Honeypots: a hidden form field, a hidden link and decoy routes.
// Anything that touches them is flagged for a limited time (not banned forever,
// because IP addresses are shared).
const { protectionsOff } = require("./owner-key");

const FLAG_TTL_MS = 24 * 60 * 60 * 1000;
const flagged = new Map(); // ip -> { until, reasons: [] }

function flag(req, reason) {
  if (protectionsOff(req)) return;
  const entry = flagged.get(req.ip) || { until: 0, reasons: [] };
  entry.until = Date.now() + FLAG_TTL_MS;
  entry.reasons = [...entry.reasons.slice(-9), reason];
  flagged.set(req.ip, entry);
  console.info(`[codeshield] flagged ${req.ip}: ${reason}`);
}

function isFlagged(req) {
  if (protectionsOff(req)) return false;
  const entry = flagged.get(req.ip);
  if (!entry) return false;
  if (entry.until < Date.now()) { flagged.delete(req.ip); return false; }
  return true;
}

// Check the hidden field on form posts. Field name must match the markup.
function honeypotField(fieldName = "website") {
  return (req, _res, next) => {
    const value = req.body && req.body[fieldName];
    if (typeof value === "string" && value.trim() !== "") flag(req, `honeypot field "${fieldName}"`);
    next();
  };
}

// Decoy routes nobody can see or reach by normal use. List them as Disallow in
// robots.txt so polite crawlers skip them and only rule-breaking bots hit them.
const DECOY_ROUTES = [
  "/internal/export-all",
  "/api/v1/admin/keys",
  "/.env.backup",
  "/graphql/internal",
];

function decoyRoutes(app, onHit) {
  for (const route of DECOY_ROUTES) {
    app.all(route, (req, res, next) => {
      flag(req, `decoy route ${route}`);
      onHit(req, res, next);
    });
  }
}

function robotsTxt() {
  return ["User-agent: *", ...DECOY_ROUTES.map((r) => `Disallow: ${r}`), ""].join("\n");
}

module.exports = { flag, isFlagged, honeypotField, decoyRoutes, robotsTxt, DECOY_ROUTES };
