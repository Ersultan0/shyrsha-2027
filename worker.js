import { alertSchema, pushAction, broadcast } from "./alerts.js";
const newYear = Date.parse("2027-01-01T00:00:00+05:00"),
  hour = 3600000;
const defaults = {
  details: "",
  hours: 12,
  prices: [
    100, 150, 200, 250, 300, 0, 0, 0, 0, 100, 100, 150, 200, 200, 300, 150, 200,
  ],
};
const schema = [
  ...alertSchema,
  "CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT,ref TEXT,amount INTEGER,created INTEGER)",

  "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,phone TEXT UNIQUE,name TEXT,pw TEXT,blocked INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT,expires INTEGER)",
  "CREATE TABLE IF NOT EXISTS trees(id TEXT PRIMARY KEY,uid TEXT UNIQUE,name TEXT,style INTEGER,blocked INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,uid TEXT,tree TEXT,kind TEXT,amount INTEGER,state TEXT,created INTEGER,deadline INTEGER,payer TEXT,paidtime TEXT,submitted INTEGER)",
  "CREATE TABLE IF NOT EXISTS wishes(id TEXT PRIMARY KEY,tree TEXT,author TEXT,content TEXT,toy INTEGER,created INTEGER)",
  "CREATE INDEX IF NOT EXISTS treeindex ON wishes(tree)",
  "CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,data TEXT)",
  "CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,value TEXT)",
  "CREATE TABLE IF NOT EXISTS limits(k TEXT PRIMARY KEY,n INTEGER,expiry INTEGER)",
  "CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY,action TEXT,created INTEGER)",
];
let ready;
const rand = () => crypto.randomUUID().replaceAll("-", "");
const bytes = (s) => new TextEncoder().encode(s);
const hex = (b) =>
  Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
const hash = async (s) => hex(await crypto.subtle.digest("SHA-256", bytes(s)));
async function password(s, salt) {
  const key = await crypto.subtle.importKey("raw", bytes(s), "PBKDF2", false, [
    "deriveBits",
  ]);
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: 100000,
        salt: bytes(salt),
      },
      key,
      256,
    ),
  );
}
function check(ok, msg = "invalid", status = 400) {
  if (!ok)
    throw Response.json(
      { error: msg },
      { status, headers: { "Cache-Control": "no-store" } },
    );
}
function field(v, max, min = 1) {
  check(
    typeof v === "string" && v.trim().length >= min && v.trim().length <= max,
  );
  return v.trim();
}
const active =
  "(o.state IN ('paid','review') OR (o.state='pending' AND o.deadline>?))";
export default {
  async fetch(req, env, ctx) {
    try {
      const url = new URL(req.url),
        path = url.pathname.slice(5),
        now = Date.now(),
        db = env.DB;
      if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
      check(db, "database", 503);
      const q = (s, ...args) => db.prepare(s).bind(...args),
        one = (...a) => q(...a).first(),
        all = async (...a) => (await q(...a).all()).results,
        run = (...a) => q(...a).run();
      check(
        req.method === "POST" &&
          req.headers.get("Origin") === url.origin &&
          req.headers.get("Content-Type") === "application/json",
        "origin",
        403,
      );
      check(Number(req.headers.get("Content-Length")) < 850000);
      const raw = await req.text();
      check(raw.length < 850000);
      const b = JSON.parse(raw);
      if (!ready)
        ready = db.batch(schema.map((s) => db.prepare(s))).catch((e) => {
          ready = null;
          throw e;
        });
      await ready;
      const token = await hash(
        req.headers.get("Cookie")?.match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1] || "",
      );
      const sess = await one(
        "SELECT uid FROM sessions WHERE token=? AND expires>?",
        token,
        now,
      );
      let uid = sess?.uid;
      const admin = uid === "admin";
      const user =
        uid && !admin
          ? await one("SELECT id,name,phone,blocked FROM users WHERE id=?", uid)
          : null;
      const headers = {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      };
      const send = (data = {}) => Response.json(data, { headers });
      const alertsDB = { one, run, all, origin: url.origin };
      const recent = () =>
        all("SELECT * FROM alerts ORDER BY id DESC LIMIT 40");
      async function alertAdmin(kind, ref = "", amount = null) {
        const row = await one(
          "INSERT INTO alerts(kind,ref,amount,created) VALUES(?,?,?,?) RETURNING *",
          kind,
          ref.slice(0, 8),
          amount,
          now,
        );
        if (row.id % 100 === 0)
          ctx.waitUntil(run("DELETE FROM alerts WHERE id<=?", row.id - 500));
        ctx.waitUntil(
          broadcast(row, alertsDB).catch(() =>
            console.warn("Push delivery unavailable"),
          ),
        );
        if (kind === "pay" && env.BOT_TOKEN && env.CHAT_ID) {
          ctx.waitUntil(
            fetch(
              "https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendMessage",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: env.CHAT_ID,
                  text: "Shyrsha • " + row.ref + " • " + url.origin + "/admin",
                }),
              },
            ),
          );
        }
      }
      async function login(id, ttl) {
        const sid = rand() + rand();
        await db.batch([
          q("DELETE FROM sessions WHERE token=? OR expires<=?", token, now),
          q(
            "INSERT INTO sessions VALUES(?,?,?)",
            await hash(sid),
            id,
            now + ttl,
          ),
        ]);
        headers["Set-Cookie"] =
          "sid=" +
          sid +
          "; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=" +
          ttl / 1000;
      }
      async function limit(tag, max) {
        const k = await hash(
          tag +
            (req.headers.get("cf-connecting-ip") || "local") +
            Math.floor(now / 600000),
        );
        const r = await one(
          "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n",
          k,
          now + 600000,
        );
        check(r.n <= max, "limit", 429);
        if (Math.random() < 0.03)
          ctx.waitUntil(run("DELETE FROM limits WHERE expiry<?", now));
      }
      if (path === "logout") {
        await run("DELETE FROM sessions WHERE token=?", token);
        headers["Set-Cookie"] =
          "sid=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure";
        return send();
      }
      check(!user?.blocked, "blocked", 403);
      if (path === "admin-login") {
        await limit("a", 10);
        check(
          env.ADMIN_PASSWORD?.length >= 10 &&
            (await hash(field(b.password, 128))) ===
              (await hash(env.ADMIN_PASSWORD)),
          "auth",
          403,
        );
        await login("admin", 4 * hour);
        return send();
      }
      if (["register", "login"].includes(path)) {
        await limit("l", 30);
        const phone = field(b.phone, 12),
          pw = field(b.password, 128, 8);
        check(/^7\d{10}$/.test(phone), "phone");
        let u = await one("SELECT * FROM users WHERE phone=?", phone);
        if (path === "register") {
          check(!u, "exists");
          const id = rand();
          const r = await run(
            "INSERT OR IGNORE INTO users(id,phone,name,pw) VALUES(?,?,?,?)",
            id,
            phone,
            field(b.name, 36),
            await password(pw, id),
          );
          check(r.meta.changes, "exists");
          await alertAdmin("register", id);
          u = { id };
        } else
          check(
            u && !u.blocked && u.pw === (await password(pw, u.id)),
            "auth",
            403,
          );
        if (uid?.startsWith("guest"))
          await run("UPDATE orders SET uid=? WHERE uid=?", u.id, uid);
        await login(u.id, (b.remember ? 720 : 24) * hour);
        return send();
      }
      const cfg =
        JSON.parse(
          (await one("SELECT value FROM settings WHERE id=1"))?.value || "null",
        ) || defaults;
      const { prices, hours, details } = cfg;
      const treeSQL =
        "SELECT t.*,o.state,o.deadline,u.blocked AS disabled FROM trees t JOIN orders o ON o.id=t.id JOIN users u ON t.uid=u.id WHERE ";
      const getTree = (id) => one(treeSQL + "t.id=?", id);
      const open = (t) =>
        t &&
        !t.disabled &&
        !t.blocked &&
        (["paid", "review"].includes(t.state) ||
          (t.state === "pending" && t.deadline > now));
      if (path === "me") {
        const tree = user ? await one(treeSQL + "t.uid=?", uid) : null;
        return send({
          user,
          admin,
          tree,
          prices,
          hours,
          now,
          newYear,
          orders: uid
            ? await all(
                "SELECT * FROM orders WHERE uid=? ORDER BY created DESC",
                uid,
              )
            : [],
          details: uid ? details : "",
        });
      }
      if (path === "profile") {
        check(user, "auth");
        const changes = [
          q("UPDATE users SET name=? WHERE id=?", field(b.name, 36), uid),
          q("UPDATE trees SET name=? WHERE uid=?", field(b.name, 36), uid),
        ];
        if (b.password) {
          const old = await one("SELECT pw FROM users WHERE id=?", uid);
          check(old.pw === (await password(field(b.old, 128), uid)), "auth");
          changes.push(
            q(
              "UPDATE users SET pw=? WHERE id=?",
              await password(field(b.password, 128, 8), uid),
              uid,
            ),
            q("DELETE FROM sessions WHERE uid=? AND token<>?", uid, token),
          );
        }
        await db.batch(changes);
        return send();
      }
      const id = rand();
      const order = (tree, kind, amount) =>
        q(
          "INSERT INTO orders(id,uid,tree,kind,amount,state,created,deadline) VALUES(?,?,?,?,?,?,?,?)",
          id,
          uid,
          tree,
          kind,
          amount,
          amount ? "pending" : "paid",
          now,
          now + hours * hour,
        );
      if (path === "create") {
        check(user, "auth");
        check(Number.isInteger(b.style) && b.style >= 0 && b.style < 5);
        check(b.amount === prices[b.style], "price");
        check(!(await one("SELECT id FROM trees WHERE uid=?", uid)), "exists");
        await db.batch([
          q(
            "INSERT INTO trees(id,uid,name,style) VALUES(?,?,?,?)",
            id,
            uid,
            user.name,
            b.style,
          ),
          order(id, "tree", b.amount),
        ]);
        await alertAdmin("tree", id, b.amount);
        return send({ id });
      }
      const wishSQL =
        " FROM wishes w JOIN orders o ON w.id=o.id WHERE w.tree=? AND " +
        active;
      if (path === "tree" || path === "wish" || path === "media") {
        const t = await getTree(field(b.tree, 32));
        check(open(t), "closed", 403);
        const unlocked = user?.id === t.uid;
        if (path === "tree") {
          const wishes = await all(
            "SELECT w.id,w.author,w.toy" +
              (unlocked
                ? ",w.content, EXISTS(SELECT 1 FROM media m WHERE m.id=w.id) AS attachment"
                : "") +
              wishSQL +
              " ORDER BY w.created DESC",
            t.id,
            now,
          );
          return send({
            id: t.id,
            name: t.name,
            style: t.style,
            wishes,
            unlocked,
          });
        }
        if (path === "media") {
          check(unlocked, "closed", 403);
          check(
            await one("SELECT w.id" + wishSQL + " AND w.id=?", t.id, now, b.id),
          );
          return send(await one("SELECT data FROM media WHERE id=?", b.id));
        }
        await limit("w", 35);
        check(Number.isInteger(b.toy) && b.toy >= 0 && b.toy < 10);
        let amount = prices[5 + b.toy];
        if (b.data) {
          check(
            typeof b.data === "string" &&
              /^data:(image\/jpeg|audio\/(webm|mp4|ogg));base64,[A-Za-z0-9+/]+=*$/.test(
                b.data,
              ) &&
              b.data.length < 770000,
            "media",
          );
          amount += prices[b.data.startsWith("data:image") ? 15 : 16];
        }
        check(amount === b.amount, "price");
        if (!uid) {
          uid = "guest" + rand();
          await login(uid, 72 * hour);
        }
        const batch = [
          order(t.id, "wish", amount),
          q(
            "INSERT INTO wishes VALUES(?,?,?,?,?,?)",
            id,
            t.id,
            field(b.author, 36),
            field(b.content, 1500),
            b.toy,
            now,
          ),
        ];
        if (b.data) batch.push(q("INSERT INTO media VALUES(?,?)", id, b.data));
        await db.batch(batch);
        await alertAdmin("wish", id, amount);
        return send({ id });
      }
      if (path === "pay") {
        check(uid, "auth");
        const r = await run(
          "UPDATE orders SET state='review',payer=?,paidtime=?,submitted=? WHERE id=? AND uid=? AND state IN ('pending','rejected')",
          field(b.payer, 60),
          field(b.time, 30),
          now,
          b.id,
          uid,
        );
        check(r.meta.changes, "exists");
        const info = await one("SELECT amount FROM orders WHERE id=?", b.id);
        await alertAdmin("pay", b.id, info.amount);
        return send();
      }
      check(admin, "auth", 403);
      if (path.startsWith("push-"))
        return send(await pushAction(path, b, alertsDB, check));
      if (path === "alerts") return send({ alerts: await recent() });
      if (path === "admin")
        return send({
          alerts: await recent(),
          cfg,
          users: await all(
            "SELECT u.id,u.phone,u.name,u.blocked,t.id AS tree,t.blocked AS locked FROM users u LEFT JOIN trees t ON u.id=t.uid",
          ),
          orders: await all(
            "SELECT o.*,t.name FROM orders o JOIN trees t ON o.tree=t.id WHERE o.amount>0 ORDER BY o.created DESC",
          ),
          count: (await one("SELECT count(*) n FROM wishes")).n,
          logs: await all("SELECT * FROM logs ORDER BY id DESC LIMIT 20"),
        });
      let change;
      if (path === "settings") {
        check(
          Number.isInteger(b.hours) &&
            b.hours > 0 &&
            b.hours <= 72 &&
            Array.isArray(b.prices) &&
            b.prices.length === 17 &&
            b.prices.every(
              (v, i) =>
                Number.isInteger(v) &&
                v >= 0 &&
                v <= 300 &&
                (i !== 0 || v === 100),
            ),
        );
        change = q(
          "INSERT OR REPLACE INTO settings VALUES(1,?)",
          JSON.stringify({
            details: field(b.details, 300, 0),
            hours: b.hours,
            prices: b.prices,
          }),
        );
      } else if (path === "decision") {
        check(["paid", "rejected", "gift"].includes(b.state));
        change = q(
          "UPDATE orders SET state=?,deadline=? WHERE id=? AND state IN ('review','pending','rejected')",
          b.state === "gift" ? "paid" : b.state,
          b.state === "rejected" ? now : now + hour,
          b.id,
        );
        if (b.state === "gift")
          change = q(
            "UPDATE orders SET state='paid',amount=0 WHERE id=? AND state!='paid'",
            b.id,
          );
      } else if (path === "block") {
        change = q(
          "UPDATE " +
            (b.tree ? "trees" : "users") +
            " SET blocked=1-blocked WHERE id=?",
          b.id,
        );
      } else check(false);
      const changes = await db.batch([
        change,
        q(
          "INSERT INTO logs(action,created) VALUES(?,?)",
          [path, b.id, b.state].join(" "),
          now,
        ),
      ]);
      check(changes[0].meta.changes, "exists");
      let kind = path;
      if (path === "decision") kind = b.state;
      if (path === "block") {
        const target = await one(
          "SELECT blocked FROM " + (b.tree ? "trees" : "users") + " WHERE id=?",
          b.id,
        );
        kind = target.blocked ? "blocked" : "unblocked";
      }
      await alertAdmin(kind, path === "settings" ? "" : b.id);
      return send();
    } catch (e) {
      if (e instanceof Response) return e;
      return Response.json({ error: "server" }, { status: 500 });
    }
  },
};
