import assert from "node:assert/strict";
import worker from "./worker.js";
process.env.TEST_LOCAL = "1";
process.env.LOCAL_DB = ":memory:";
const { DB } = await import("./local.js");
const env = { DB, ADMIN_PASSWORD: crypto.randomUUID() };
const start = Date.parse("2026-12-27T09:00:00Z");
let now = start;
Date.now = () => now;
const sessions = {};
async function call(who, route, payload = {}, status = 200) {
  const origin = "https://example.com",
    body = JSON.stringify(payload);
  const r = await worker.fetch(
    new Request(origin + "/api/" + route, {
      method: "POST",
      headers: {
        origin,
        "Content-Type": "application/json",
        "Content-Length": String(body.length),
        Cookie: sessions[who] || "",
      },
      body,
    }),
    env,
    { waitUntil() {} },
  );
  const cookie = r.headers.get("set-cookie");
  if (cookie) sessions[who] = cookie.split(";")[0];
  const data = await r.json();
  assert.equal(r.status, status, route + " " + data.error);
  return data;
}
const credentials = {
  name: "Owner",
  phone: "70000000000",
  password: crypto.randomUUID(),
};
await call("o", "register", credentials);
await call("o", "create", { amount: 0, style: 0 }, 400);
const { id: tree } = await call("o", "create", { amount: 100, style: 0 });
await call("o", "create", { amount: 100, style: 0 }, 400);
const { id } = await call("g", "wish", {
  tree,
  author: "Anon",
  toy: 0,
  content: "Private text",
  amount: 150,
  data: "data:image/jpeg;base64,YWJj",
});
assert.equal(
  (await call("o", "tree", { tree })).wishes[0].content,
  "Private text",
);
assert((await call("o", "media", { tree, id })).data);
for (const who of ["g", "x"]) {
  const data = await call(who, "tree", { tree });
  assert.equal(data.wishes.length, 1);
  assert(!JSON.stringify(data).includes("Private text"));
  await call(who, "media", { tree, id }, 403);
}
await call("g", "admin", {}, 403);
await call("g", "pay", { id: tree, payer: "X", time: "10:00" }, 400);
await call("g", "pay", { id, payer: "X", time: "10:00" });
now += 12 * 3600000;
await call("o", "tree", { tree }, 403);
await call("o", "pay", { id: tree, payer: "Owner", time: "12:00" });
env.ADMIN_PASSWORD = crypto.randomUUID().slice(0, 9);
await call("a", "admin-login", { password: env.ADMIN_PASSWORD }, 403);
env.ADMIN_PASSWORD += "Z";
await call("a", "admin-login", { password: env.ADMIN_PASSWORD + "!" }, 403);
await call("a", "admin-login", { password: env.ADMIN_PASSWORD });
await call("g", "alerts", {}, 403);
await call("o", "push-key", {}, 403);
const history = (await call("a", "alerts")).alerts;
assert.deepEqual(
  history.map((r) => r.kind),
  ["pay", "pay", "wish", "tree", "register"],
);
assert.equal(history[0].amount, 100);
assert(!JSON.stringify(history).includes("Private text"));
assert(!JSON.stringify(history).includes(credentials.phone));
assert(!JSON.stringify(history).includes("Owner"));
const { key } = await call("a", "push-key");
assert.equal(key.length, 87);
assert.equal((await call("a", "push-key")).key, key);
const client = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"],
);
const endpoint = "https://fcm.googleapis.com/fcm/send/test-only";
const subscription = {
  endpoint,
  keys: {
    auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString(
      "base64url",
    ),
    p256dh: Buffer.from(
      await crypto.subtle.exportKey("raw", client.publicKey),
    ).toString("base64url"),
  },
};
await call("g", "push-on", { subscription, mode: "pay" }, 403);
await call(
  "a",
  "push-on",
  {
    subscription: { ...subscription, endpoint: "https://example.org/" },
    mode: "all",
  },
  400,
);
const original = globalThis.fetch;
let sent = 0;
globalThis.fetch = async (url, request) => {
  assert.equal(url, endpoint);
  assert.equal(request.headers["content-encoding"], "aes128gcm");
  assert(request.headers.authorization.startsWith("vapid "));
  sent++;
  return new Response("", { status: 201 });
};
await call("a", "push-on", { subscription, mode: "pay" });
assert.equal((await call("a", "push-status", { endpoint })).mode, "pay");
assert.equal((await call("a", "push-test", { endpoint })).ok, true);
assert.equal(sent, 1);
await call("a", "push-off", { endpoint });
assert.equal((await call("a", "push-status", { endpoint })).enabled, false);
globalThis.fetch = original;
console.log(
  "PASS: private admin feed, push opt-in, mocked delivery, unsubscribe",
);
for (const key of [tree, id])
  await call("a", "decision", { id: key, state: "paid" });
await call("o", "logout");
await call("o", "login", credentials);
now = Date.parse("2026-12-31T18:58:59Z");
await call("o", "login", credentials);
assert.equal((await call("o", "tree", { tree })).unlocked, true);
now += 1000;
assert.equal(
  (await call("o", "tree", { tree })).wishes[0].content,
  "Private text",
);
assert((await call("o", "media", { tree, id })).data);
assert.equal((await call("g", "tree", { tree })).wishes[0].content, undefined);
await call("g", "media", { tree, id }, 403);
console.log(
  "PASS: prices, one tree, expiry, review, owner-only text and media, immediate delivery",
);
