// Generates a new owner key and the hash to store as CODESHIELD_OWNER_HASH.
// This is also the recovery tool: if the key is lost, run it again,
// replace the env var on your host, and redeploy.
//
//   node generate-owner-key.js
const crypto = require("crypto");
const { hashKey } = require("./owner-key");

const key = crypto.randomBytes(32).toString("base64url");
const hash = hashKey(key);

console.log("\nOwner key (store it in a password manager, it is shown only once):\n");
console.log("  " + key + "\n");
console.log("Set this on your server (env var or secret store, never in the repo):\n");
console.log("  CODESHIELD_OWNER_HASH=" + hash + "\n");
