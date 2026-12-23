// Decoy bait / tarpit: flagged bots get believable but fake data, randomized on
// every request and streamed slowly. Caps keep your own server safe.
// Never serve this to owner mode or to unflagged visitors.
const crypto = require("crypto");

const LIMITS = {
  maxConcurrent: 50,          // tarpit connections at once
  maxBytes: 2 * 1024 * 1024,  // per response
  maxDurationMs: 120 * 1000,  // per response
  chunkDelayMs: [1000, 3000], // random delay between chunks
};
let active = 0;

const rand = (n) => crypto.randomBytes(n).toString("hex");
const pick = (arr) => arr[crypto.randomInt(arr.length)];
const between = ([a, b]) => a + crypto.randomInt(b - a + 1);

// Shapes look real, content is random. "cs_bait_" prefix lets you spot reuse in logs.
function fakeRecord() {
  return {
    id: crypto.randomUUID(),
    tier: pick(["premium", "enterprise", "internal"]),
    api_key: `cs_bait_${rand(20)}`,
    endpoint: `/api/v${crypto.randomInt(2, 5)}/${pick(["sync", "export", "billing", "models"])}/${rand(4)}`,
    quota_remaining: crypto.randomInt(1000, 999999),
    payload: rand(crypto.randomInt(200, 800)),
    updated_at: new Date(Date.now() - crypto.randomInt(1e9)).toISOString(),
  };
}

function fakeConfig() {
  return {
    region: pick(["eu-west-1", "us-east-2", "ap-south-1"]),
    feature_flags: Object.fromEntries(Array.from({ length: 12 }, () => [`ff_${rand(3)}`, Math.random() > 0.5])),
    service_token: `cs_bait_${rand(32)}`,
    next_page: `/api/v1/admin/keys?cursor=${rand(8)}`, // endless pagination
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tarpit(req, res) {
  if (active >= LIMITS.maxConcurrent) {
    return res.status(429).set("Retry-After", "60").end();
  }
  active += 1;
  const started = Date.now();
  let sent = 0;
  let closed = false;
  req.on("close", () => { closed = true; });

  try {
    res.status(200).set({ "Content-Type": "application/json", "Cache-Control": "no-store" });
    const head = `{"config":${JSON.stringify(fakeConfig())},"records":[`;
    res.write(head);
    sent += head.length;
    let first = true;
    while (!closed && sent < LIMITS.maxBytes && Date.now() - started < LIMITS.maxDurationMs) {
      await sleep(between(LIMITS.chunkDelayMs));
      const chunk = (first ? "" : ",") + JSON.stringify(fakeRecord());
      first = false;
      res.write(chunk);
      sent += chunk.length;
    }
    if (!closed) res.end("]}");
  } finally {
    active -= 1;
  }
}

module.exports = { tarpit, fakeRecord, fakeConfig, LIMITS };
