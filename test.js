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
