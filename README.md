# codeshield

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/ikramarshad)

An [Agent Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview) that adds
**opt-in anti-bot and anti-reverse-engineering protection to apps you own**, while you, the app
owner, always keep full access through an owner key.

When you invoke it, codeshield first shows a menu of protections and applies **only the ones you pick**.

> **For your own apps only.** codeshield protects apps you own or are authorized to change. It is not
> a tool for getting around other sites' protections, attacking third parties or hiding malicious code.
> Every protection is designed to stay invisible and harmless for real users.

## What it can add

| # | Protection | What it does |
|---|------------|--------------|
| 1 | **Owner key** (always on) | A secret key switches your session into *owner mode*: every protection off, full editing. Only a salted hash is stored. Comes with a recovery path. |
| 2 | **Honeypots** | Hidden form fields, hidden links and decoy routes that humans never see. Anything that touches them is flagged as a bot (time-limited flag). |
| 3 | **Decoy bait / tarpit** | Flagged bots get important-looking but fake endpoints, config, tokens and "premium" data: large, randomized on every request, streamed slowly. It wastes the bot's time, bandwidth and API quota. Never served to owner mode or normal visitors. |
| 4 | **Code obfuscation** | Minified and obfuscated production bundles, no public source maps. |
| 5 | **Rotating selectors** | Class names, IDs and data attributes change per build or session, so scrapers built on fixed selectors break. Your own code and tests keep stable hooks. |
| 6 | **Rate limit + soft challenge** | Per-IP/session limits; over the limit a light challenge first, then `429`. No CAPTCHA wall for normal use. |
| 7 | **Automation-signal detection** | Scores signals like `navigator.webdriver`, headless hints and impossible timing. A score only feeds the other protections; one signal never blocks anyone. |

## Install

### Claude Code

```bash
# personal skill (all projects)
git clone https://github.com/ikramarshad/codeshield ~/.claude/skills/codeshield

# or project skill (shared with your team through the repo)
git clone https://github.com/ikramarshad/codeshield .claude/skills/codeshield
```

### Claude.ai / Claude desktop

Download this repo as a ZIP (**Code > Download ZIP**) and upload it under **Settings > Capabilities > Skills**.

### Other agents

`SKILL.md` is plain Markdown with `name` and `description` frontmatter, so any agent that supports
the Agent Skills format can load the folder.

## Usage

Ask your agent in your app's project, for example:

```
Use codeshield on this app.
```

It inspects the app, then shows the menu:

```
codeshield: choose the protections to add

 [1] Owner key (required, always on)
 [2] Honeypots
 [3] Decoy bait / tarpit
 [4] Code obfuscation
 [5] Rotating selectors
 [6] Rate limit + soft challenge
 [7] Automation-signal detection

Reply with the numbers you want (1 is always included).
```

Reply with something like `1,2,3,7` or `all`. You can also name them up front:
`Use codeshield with honeypots and rate limiting.`

All protections end up behind one config with an on/off flag each, so you can switch any of them off later.

## Owner key safety

- The key is generated once and shown **once**. Store it in a password manager.
- Only a salted scrypt hash is stored, in an environment variable or secret store, never in the repo or the client bundle.
- Owner mode is a signed, `httpOnly`, `SameSite=Strict` cookie. Failed key attempts are rate limited and logged.
- **If you lose the key, you are not locked out:**
  1. Run `node generate-owner-key.js` to make a new key and hash.
  2. Replace `CODESHIELD_OWNER_HASH` on your host and redeploy.
  3. Emergency kill switch: set `CODESHIELD_DISABLED=1` to turn every protection off without the key.

Recovery never depends on the app's own UI or on email codes working.

## Reference code

[`examples/`](examples/) has a small, working Express reference that the skill adapts to your stack:

| File | Shows |
|------|-------|
| [`examples/express/owner-key.js`](examples/express/owner-key.js) | Hashing and verifying the owner key, owner-mode cookie, kill switch |
| [`examples/express/honeypot.js`](examples/express/honeypot.js) | Honeypot field check, decoy routes, `robots.txt`, time-limited flags |
| [`examples/express/decoy-tarpit.js`](examples/express/decoy-tarpit.js) | Randomized fake payloads streamed slowly, with caps on connections, bytes and time |
| [`examples/express/server.js`](examples/express/server.js) | Everything wired together |
| [`examples/express/generate-owner-key.js`](examples/express/generate-owner-key.js) | New key + hash (also the recovery tool) |
| [`examples/frontend/honeypot-form.html`](examples/frontend/honeypot-form.html) | Accessible honeypot markup, hidden decoy link, light automation signals |

Try it:

```bash
cd examples/express
npm install
node generate-owner-key.js        # copy the key and the hash
export CODESHIELD_OWNER_HASH='scrypt$...'
export CODESHIELD_SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
npm start
```

Then:

```bash
curl localhost:3000/api/products                                   # real data
curl -X POST -d 'website=spam' localhost:3000/contact              # fills the honeypot, flags you
curl -m 5 localhost:3000/api/products                              # now: slow, fake, randomized data
curl -c jar -H 'content-type: application/json' \
     -d '{"key":"YOUR_KEY"}' localhost:3000/owner/login            # owner mode
curl -b jar localhost:3000/api/products                            # real data again
```

The in-memory stores in the example are for clarity. In production use a shared store (Redis, KV)
so flags and limits work across instances.

## Design principles

- **Opt-in:** nothing is added that the owner didn't choose.
- **Invisible to humans:** no extra clicks, no slowdowns, honeypots are not focusable or announced by screen readers.
- **Score, don't guess:** one weak signal never blocks; flags expire because IPs are shared.
- **No collateral damage:** decoys only cost the bot inside your own app. No traffic to third parties, no exploits, no real secrets in bait, and hard caps so the tarpit can't overload your server.
- **Obfuscation is not secrecy:** anything shipped to the browser can be read. Keep secrets on the server.

## License

[MIT](LICENSE)

## Support

codeshield is free and open source. If it helped you, you can support my work on [GitHub Sponsors](https://github.com/sponsors/ikramarshad) ❤ (one-time from $3 or monthly from $2).
