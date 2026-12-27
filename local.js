// Local development only. Node 24+
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import worker from "./worker.js";
export const db = new DatabaseSync(process.env.LOCAL_DB || "local.sqlite");
export const DB = {
  prepare(sql) {
    return {
      bind(...a) {
        this.args = a;
        return this;
      },
      first() {
        return db.prepare(sql).get(...this.args);
      },
      all() {
        return { results: db.prepare(sql).all(...this.args) };
      },
      run() {
        return { meta: db.prepare(sql).run(...(this.args || [])) };
      },
    };
  },
  async batch(items) {
    db.exec("BEGIN");
    try {
      const r = items.map((i) => i.run());
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  },
};
const origin = "http://localhost:8787";
if (!process.env.TEST_LOCAL)
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      if (url.pathname.startsWith("/api/")) {
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) body += chunk;
        const r = await worker.fetch(
          new Request(url, {
            method: req.method,
            headers: {
              ...req.headers,
              "content-length": String(Buffer.byteLength(body)),
            },
            body: body || undefined,
          }),
          { DB, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD },
          { waitUntil() {} },
        );
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(await r.text());
        return;
      }
      const p = /^\/[\w-]+\.(css|js|webmanifest|svg)$/.test(url.pathname)
        ? url.pathname
        : "/index.html";
      res.setHeader(
        "Content-Type",
        p.endsWith("webmanifest")
          ? "application/manifest+json"
          : p.endsWith("svg")
            ? "image/svg+xml"
            : p.endsWith("js")
              ? "application/javascript"
              : p.endsWith("css")
                ? "text/css"
                : "text/html;charset=utf-8",
      );
      res.end(await readFile("public" + p));
    } catch {
      res.writeHead(500);
      res.end();
    }
  }).listen(8787, "127.0.0.1", () => console.log(origin));
