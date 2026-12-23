---
name: codeshield
description: Adds opt-in anti-bot and anti-reverse-engineering protection to an app you own (owner key, honeypots, decoy/tarpit bait, obfuscation, rotating selectors, rate limits, automation-signal checks). Always shows a protection menu first and applies only what the owner picks.
---

# codeshield

Protect **your own** web app from scrapers, automation bots and casual reverse engineering, without
locking yourself out and without bothering real users.

## Ground rules (read before doing anything)

1. **Only for apps the requester owns or is authorized to change.** If the request is to get around
   another site's protection, to attack a third party, or to hide malware, stop and decline.
2. **Invisible to real users.** Every protection must be undetectable and harmless for a normal human
   visitor: no extra clicks, no slowdowns, no broken accessibility. Screen readers and keyboard users
   must never reach a honeypot.
3. **The owner is never locked out.** The owner key is always added first and always has a recovery
   path that does not depend on the app itself.
4. **No collateral damage.** Decoys only waste the bot's own time and bandwidth inside the owner's app.
   Never send traffic to third parties, never serve malware or exploits, never put real secrets in bait.
5. **Apply only what the owner selects.** Never add an option they did not pick.

## Step 1: Inspect the app

Before showing the menu, look at the project quickly so the options can be tailored:

- Stack: frontend framework, backend/runtime, build tool, hosting (static only, serverless, server).
- Where requests enter (router, middleware, edge functions) and where config/secrets live.
- Whether a server exists. Static-only sites can't run server-side honeypot checks, rate limits or
  tarpits; say so in the menu and mark those options as "needs a backend/edge function".

## Step 2: Show the protection menu (always, before writing code)

Present this menu and wait for the owner's choice. Ask for numbers (e.g. `1,2,3,6`) or `all`.

```
codeshield: choose the protections to add

 [1] Owner key (required, always on)
     Secret key that switches the app into owner mode: all obstruction off, full editing.
     Only a hash is stored. Includes a documented recovery path.
 [2] Honeypots
     Hidden form fields, hidden links and decoy routes that humans never see or reach.
     Anything that touches them is flagged as a bot.
 [3] Decoy bait / tarpit
     Flagged bots get important-looking but fake endpoints, config, tokens and "premium" data.
     Payloads are large, randomized each time and streamed slowly, wasting the bot's time and quota.
     Never served to owner mode or to normal visitors.
 [4] Code obfuscation
     Minify + obfuscate production bundles; strip source maps from public builds.
 [5] Rotating selectors
     Class names / IDs / data attributes change per build or per session, so scrapers that rely
     on fixed selectors break. Your own code and tests keep stable hooks.
 [6] Rate limit + soft challenge
     Per-IP/session limits. Over the limit, show a light challenge instead of a hard block.
 [7] Automation-signal detection
     Score signals like navigator.webdriver, headless hints, impossible timing and missing
     interaction. A high score feeds the other protections; it never blocks on its own.

Reply with the numbers you want (1 is always included).
```

If the owner already listed their choices in the request, confirm them in one line instead of
re-asking.

## Step 3: Apply the selected protections

Apply in this order: 1, 7, 2, 6, 3, 5, 4. Adapt the reference code in `examples/` to the app's stack
instead of pasting it blindly. Keep every protection behind one config object (for example
`codeshield.config.js`) with an on/off flag per protection, so the owner can switch any of them off.

### [1] Owner key (always)

- Generate a long random key (at least 32 bytes, e.g. `crypto.randomBytes(32).toString("base64url")`).
  Show it to the owner **once** and tell them to store it in a password manager.
- Store only a slow hash (scrypt, argon2id or bcrypt) with its salt, in an environment variable or
  secret store, never in the repo or client bundle.
- The owner proves the key once (login form, header or CLI) and receives a signed, httpOnly, Secure,
  SameSite=Strict session cookie. Compare in constant time.
- Owner mode turns **every** protection off for that session: no honeypot flags, no decoys, no rate
  limits, no challenges, readable selectors and full editing.
- **Recovery path** (document it in the app's README, section "codeshield recovery"):
  - Primary: replace the hash with a new one via the host's environment variables or secret store
    (`node generate-owner-key.js`, paste the new hash, redeploy).
  - Kill switch: setting `CODESHIELD_DISABLED=1` turns every protection off without needing the key.
  - Never make recovery depend on email codes or the app's own UI working.
- Rate limit and log failed owner-key attempts.

### [2] Honeypots

- Form field: an extra input with a plausible name (`website`, `company_url`), hidden with off-screen
  CSS (not `type="hidden"`), plus `tabindex="-1"`, `autocomplete="off"` and `aria-hidden="true"` on
  its wrapper. A filled value means bot.
- Hidden link: a link to a decoy route (e.g. `/internal/export-all`) inside an `aria-hidden`,
  off-screen container. Add the route to `robots.txt` as `Disallow`, so well-behaved crawlers stay
  out and only rule-breaking bots hit it.
- Decoy routes: realistic-looking paths (`/api/v1/admin/keys`, `/.env.backup`, `/graphql/internal`)
  that no real page links to visibly.
- A hit marks the IP/session as `flagged` for a limited time (e.g. 24 h). Use a time-limited flag,
  not a permanent ban, because IPs are shared.

### [3] Decoy bait / tarpit

Only for requests already flagged (honeypot hit, high automation score or repeated rate-limit
violations). Never for owner mode, never for unflagged visitors.

- Serve fake but believable data: config blobs, "API keys" with the right shape but random content,
  "premium" records, pagination that never ends.
- Randomize every response (new IDs, values, ordering) so it can't be cached or deduplicated.
- Large and slow: stream chunks with delays (e.g. 1 small chunk every 1-3 s), up to a cap.
- Protect your own server: cap concurrent tarpit connections (e.g. 50), cap total bytes and duration
  per response, and fall back to a plain `429` when the cap is reached.
- Bait must never contain real secrets, real user data, links to third-party sites or executable
  payloads. Mark generated tokens with a recognizable prefix in your logs so you can spot reuse.

### [4] Code obfuscation

- Production builds only. Minify (esbuild/terser) and, if chosen, run `javascript-obfuscator` with
  moderate settings (string array + identifier renaming; avoid heavy control-flow flattening on hot
  paths).
- Disable public source maps, or upload them privately to your error tracker.
- Never treat obfuscation as security for secrets: anything shipped to the browser is readable.
  Keep secrets on the server.

### [5] Rotating selectors

- Use CSS Modules / hashed class names with a salt that changes per build (e.g.
  `[hash:base64:6]` with a build-time salt), or per-session attribute names injected server-side.
- Keep stable hooks for the owner's own code and tests (`data-testid` stripped from public builds, or
  only kept in owner mode).
- Optionally add harmless decoy elements with selector names scrapers like (`.price`, `#email`)
  that are hidden and `aria-hidden`.

### [6] Rate limit + soft challenge

- Sliding-window limit per IP and per session (e.g. 60 req/min on pages, tighter on auth and APIs).
- Over the limit: first a soft challenge (small proof-of-work, or a simple confirm button page with a
  short wait), then `429` with `Retry-After`. Never a CAPTCHA on every request.
- Owner mode bypasses limits. Allow-list the owner's monitoring and known good bots if wanted.

### [7] Automation-signal detection

- Client signals: `navigator.webdriver`, missing or zero plugins/languages, headless user-agent hints,
  no pointer/keyboard events before submit, form submitted faster than a human could type.
- Server signals: missing usual headers, header order anomalies, request bursts, honeypot hits.
- Combine into a score. A single signal never blocks; the score only decides whether to flag (and so
  serve decoys or challenges). Log the reasons to help tune false positives.

## Step 4: Verify and hand over

- Run the app's tests. Add tests that: a normal request works and is not flagged; filling the
  honeypot flags; a flagged request gets decoy data; owner mode disables everything.
- Check accessibility: honeypots are not focusable and not announced by screen readers.
- Tell the owner, in plain words: what was added, where the config lives, how to switch each
  protection off, the owner-key recovery steps, and the kill switch.
- Remind them to store the owner key now; it is not shown again.

## Reference code

See `examples/` in this skill:

- `examples/express/owner-key.js`: hashing, verifying the owner key and the owner-mode session.
- `examples/express/honeypot.js`: honeypot field check, decoy routes and the bot flag store.
- `examples/express/decoy-tarpit.js`: randomized, slow-streamed fake payloads with safety caps.
- `examples/express/server.js`: wiring everything together.
- `examples/express/generate-owner-key.js`: creates a key and its hash (also the recovery tool).
- `examples/frontend/honeypot-form.html`: accessible honeypot markup and a hidden decoy link.
