import { buildPushPayload } from "@block65/webcrypto-web-push";

export const alertSchema = [
  "CREATE TABLE IF NOT EXISTS push_identity(id INTEGER PRIMARY KEY,publicKey TEXT,privateKey TEXT)",
  "CREATE TABLE IF NOT EXISTS push_clients(endpoint TEXT PRIMARY KEY,subscription TEXT,mode TEXT,lang TEXT,created INTEGER)",
];
const b64url = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
async function identity({ one, run }) {
  const query = "SELECT publicKey,privateKey FROM push_identity WHERE id=1";
  let key = await one(query);
  if (!key) {
    const pair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    );
    const pub = b64url(await crypto.subtle.exportKey("raw", pair.publicKey));
    const priv = (await crypto.subtle.exportKey("jwk", pair.privateKey)).d;
    await run("INSERT OR IGNORE INTO push_identity VALUES(1,?,?)", pub, priv);
    key = await one(query);
  }
  return key;
}
function validEndpoint(value) {
  try {
    const u = new URL(value);
    return (
      value.length <= 2048 &&
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
        u.hostname,
      )
    );
  } catch {
    return false;
  }
}
async function deliver(client, data, db) {
  const sub = JSON.parse(client.subscription);
  if (!validEndpoint(sub.endpoint)) return false;
  const payload = await buildPushPayload(
    {
      data: { ...data, lang: client.lang },
      options: { ttl: 3600, urgency: "high" },
    },
    sub,
    { ...(await identity(db)), subject: db.origin + "/admin" },
  );
  const response = await fetch(sub.endpoint, { ...payload, redirect: "error" });
  if ([404, 410].includes(response.status))
    await db.run("DELETE FROM push_clients WHERE endpoint=?", client.endpoint);
  return response.ok;
}
export async function pushAction(path, b, db, check) {
  if (path === "push-key") return { key: (await identity(db)).publicKey };
  const endpoint = b.subscription?.endpoint || b.endpoint;
  check(validEndpoint(endpoint));
  if (path === "push-off") {
    await db.run("DELETE FROM push_clients WHERE endpoint=?", endpoint);
    return {};
  }
  const old = await db.one(
    "SELECT * FROM push_clients WHERE endpoint=?",
    endpoint,
  );
  if (path === "push-status") return { enabled: !!old, mode: old?.mode };
  if (path === "push-test") {
    check(old);
    return { ok: await deliver(old, { kind: "test" }, db) };
  }
  check(path === "push-on" && ["pay", "main", "all"].includes(b.mode));
  const { keys } = b.subscription;
  check(/^[\w-]{87}$/.test(keys?.p256dh) && /^[\w-]{22}$/.test(keys?.auth));
  check(old || (await db.one("SELECT COUNT(*) AS n FROM push_clients")).n < 10);
  await db.run(
    "INSERT OR REPLACE INTO push_clients VALUES(?,?,?,?,?)",
    endpoint,
    JSON.stringify({
      endpoint,
      keys: { auth: keys.auth, p256dh: keys.p256dh },
    }),
    b.mode,
    b.lang === "ru" ? "ru" : "kk",
    Date.now(),
  );
  return { enabled: true };
}
export async function broadcast(row, db) {
  const clients = await db.all("SELECT * FROM push_clients");
  await Promise.allSettled(
    clients
      .filter(
        (c) =>
          c.mode === "all" ||
          row.kind === "pay" ||
          (c.mode === "main" && !["register", "wish"].includes(row.kind)),
      )
      .map((c) => deliver(c, row, db)),
  );
}
