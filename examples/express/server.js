// Minimal Express app showing codeshield's pieces wired together.
//   npm install express cookie-parser
//   node generate-owner-key.js           -> set CODESHIELD_OWNER_HASH
//   CODESHIELD_OWNER_HASH=... CODESHIELD_SESSION_SECRET=... node server.js
const express = require("express");
const cookieParser = require("cookie-parser");
const path = require("path");
const { ownerMode, ownerLoginHandler, protectionsOff } = require("./owner-key");
const { honeypotField, decoyRoutes, isFlagged, robotsTxt } = require("./honeypot");
const { tarpit } = require("./decoy-tarpit");

const storedHash = process.env.CODESHIELD_OWNER_HASH;
const secret = process.env.CODESHIELD_SESSION_SECRET;
if (!storedHash || !secret) {
  console.error("Set CODESHIELD_OWNER_HASH and CODESHIELD_SESSION_SECRET first.");
  process.exit(1);
}

const app = express();
app.set("trust proxy", 1); // so req.ip is the client behind your proxy/CDN
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(ownerMode({ secret }));

// [1] Owner key
app.post("/owner/login", ownerLoginHandler({ storedHash, secret }));
app.get("/owner/status", (req, res) => res.json({ owner: req.codeshield.owner }));

// [2] Honeypots: robots.txt + decoy routes (hits are flagged, then tarpitted)
app.get("/robots.txt", (_req, res) => res.type("text/plain").send(robotsTxt()));
decoyRoutes(app, (req, res) => (protectionsOff(req) ? res.status(404).end() : tarpit(req, res)));

// [3] Flagged clients get decoy bait on API routes; everyone else gets the real thing.
app.use("/api", (req, res, next) => (isFlagged(req) ? tarpit(req, res) : next()));

app.post("/contact", honeypotField("website"), (req, res) => {
  if (isFlagged(req)) return res.json({ ok: true }); // pretend success, drop silently
  // ...handle the real message here...
  res.json({ ok: true });
});

app.get("/api/products", (_req, res) => res.json([{ id: 1, name: "Real product" }]));
app.use(express.static(path.join(__dirname, "..", "frontend")));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`codeshield example on http://localhost:${port}`));
