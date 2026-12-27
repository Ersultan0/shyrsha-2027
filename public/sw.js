import { alertText } from "./alert-text.js";
self.addEventListener("push", (event) => {
  const row = event.data?.json() || { kind: "test" };
  event.waitUntil(
    self.registration.showNotification("Shyrsha Admin", {
      body: alertText(row, row.lang === "ru"),
      tag: "shyrsha-" + (row.id || "test"),
      icon: "/admin-icon.svg",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const open = list.find((c) => new URL(c.url).pathname === "/admin");
      if (open) {
        await open.focus();
        open.postMessage("refresh-alerts");
        return;
      }
      return self.clients.openWindow("/admin");
    })(),
  );
});
