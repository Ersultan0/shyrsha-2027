import { alertText } from "./alert-text.js";
const ru = localStorage.lang === "ru",
  L = (k, r) => (ru ? r : k);
const $ = (id) => document.getElementById(id);
const modes = {
  main: L(
    "Төлем, шырша және админ әрекеттері",
    "Платежи, ёлки и действия админа",
  ),
  pay: L("Тек «Төледім»", "Только «Я оплатил»"),
  all: L(
    "Барлығы, тіркелу мен тілектер де",
    "Все, включая регистрации и пожелания",
  ),
};
let stop;
export function attachAlerts({ api, toast, rows, date, refresh }) {
  stop?.();
  const box = $("adminAlerts");
  if (!box) return;
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "/admin.webmanifest";
  document.head.append(manifest);
  const title = "Shyrsha • 2027";
  let mode = localStorage.alertMode || "main",
    seen = Number(localStorage.seenAlert || 0),
    busy = false,
    sub = null,
    registration = null,
    enabled = false,
    key;
  box.innerHTML =
    '<details class="line"><summary>🔔 ' +
    L("Хабарламалар", "Уведомления") +
    ' <em id="unread"></em></summary><div class="stack"><label>' +
    L("Хабарлама түрі", "События") +
    '<select id="alertMode">' +
    Object.entries(modes)
      .map(([k, v]) => '<option value="' + k + '">' + v + "</option>")
      .join("") +
    '</select></label><small id="pushState"></small><div class="tools"><button type="button" id="subscribe" disabled></button><button type="button" id="tryPush">' +
    L("Сынау", "Проверить") +
    '</button></div><button class="small" type="button" id="markRead">' +
    L("Оқылды деп белгілеу", "Отметить прочитанными") +
    '</button><div class="stack" id="alertList" aria-live="polite"></div></div></details><button type="button" class="gold" id="newItems"></button>';
  const modeField = $("alertMode"),
    status = $("pushState"),
    toggle = $("subscribe"),
    test = $("tryPush"),
    newItems = $("newItems");
  newItems.style.display = "none";
  modeField.value = mode;
  const accepts = (r) =>
    mode === "all" ||
    r.kind === "pay" ||
    (mode === "main" && !["register", "wish"].includes(r.kind));
  function draw() {
    if (!box.isConnected) return;
    const list = rows.filter(accepts),
      n = list.filter((r) => r.id > seen).length;
    $("unread").textContent = n ? "(" + n + ")" : "";
    document.title = (n ? "(" + n + ") " : "") + title;
    const holder = $("alertList");
    holder.replaceChildren();
    holder.style.cssText = "max-height:320px;overflow:auto";
    if (!list.length)
      holder.textContent = L("Жаңа хабарлама жоқ", "Нет уведомлений");
    for (const row of list) {
      const el = document.createElement("div"),
        d = document.createElement("small");
      el.className = "line";
      el.textContent = (row.id > seen ? "🟡 " : "") + alertText(row, ru);
      d.textContent = date(row.created);
      el.append(d);
      holder.append(el);
    }
  }
  draw();
  $("markRead").onclick = () => {
    seen = rows[0]?.id || seen;
    localStorage.seenAlert = seen;
    draw();
  };
  const renderButtons = () => {
    toggle.textContent = enabled
      ? L("Осы құрылғыда өшіру", "Отключить на устройстве")
      : L("Телефонға хабарлама қосу", "Включить уведомления");
    test.style.display = enabled ? "" : "none";
    status.textContent = enabled
      ? L("Бұл құрылғыға push қосылды.", "Push включён на устройстве.")
      : L("Push қосылмаған.", "Push выключен.");
  };
  renderButtons();
  const change = async (fn) => {
    test.disabled = toggle.disabled = modeField.disabled = true;
    try {
      await fn();
      renderButtons();
    } catch (e) {
      status.textContent =
        L(
          "Орындалмады. Хабарлама рұқсатын тексер. ",
          "Не удалось. Проверьте разрешение. ",
        ) + e.message;
    } finally {
      test.disabled = modeField.disabled = false;
      toggle.disabled = !key;
    }
  };
  const subscribe = async () =>
    api("push-on", {
      subscription: sub.toJSON(),
      mode,
      lang: ru ? "ru" : "kk",
    });
  modeField.onchange = async () => {
    const prev = mode;
    mode = modeField.value;
    await change(async () => {
      try {
        if (enabled) await subscribe();
        localStorage.alertMode = mode;
        draw();
      } catch (e) {
        modeField.value = mode = prev;
        throw e;
      }
    });
    if (!key) unsupported();
  };
  function unsupported() {
    toggle.style.display = "none";
    status.textContent = L(
      "iPhone-да Safari → Бөлісу → Басты экранға қосу. Сосын белгішеден аш. Басқа құрылғыда push қолдайтын браузер қажет.",
      "На iPhone откройте Safari → Поделиться → На экран «Домой» и запустите с иконки. На других устройствах нужен браузер с push.",
    );
  }
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  )
    unsupported();
  else
    change(async () => {
      registration = await navigator.serviceWorker.register("/sw.js", {
        type: "module",
        scope: "/admin",
      });
      await navigator.serviceWorker.ready;
      key = (await api("push-key")).key;
      sub = await registration.pushManager.getSubscription();
      if (sub) {
        const state = await api("push-status", { endpoint: sub.endpoint });
        enabled = state.enabled;
        if (enabled) {
          mode = modeField.value = state.mode;
          localStorage.alertMode = mode;
          draw();
        }
      }
    });
  toggle.onclick = () =>
    change(async () => {
      if (enabled) {
        await api("push-off", { endpoint: sub.endpoint });
        enabled = false;
        await sub.unsubscribe();
        sub = null;
        return;
      }
      if ((await Notification.requestPermission()) !== "granted")
        throw Error(L("Рұқсат берілмеді", "Нет разрешения"));
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(
          atob(key.replaceAll("-", "+").replaceAll("_", "/") + "="),
          (c) => c.charCodeAt(0),
        ),
      });
      await subscribe();
      enabled = true;
    });
  test.onclick = () =>
    change(async () => {
      const r = await api("push-test", { endpoint: sub.endpoint });
      if (!r.ok) throw Error("Push");
      toast(
        L("Сынақ хабарламасы жіберілді", "Тестовое уведомление отправлено"),
      );
    });
  newItems.onclick = () => refresh().catch((e) => toast(e.message));
  async function poll() {
    if (!box.isConnected) {
      stopLocal();
      return;
    }
    if (document.hidden || busy) return;
    busy = true;
    try {
      const { alerts } = await api("alerts");
      if (!box.isConnected) return;
      if ((alerts[0]?.id || 0) > (rows[0]?.id || 0)) {
        const item = alerts.find(
          (r) => r.id > (rows[0]?.id || 0) && accepts(r),
        );
        rows = alerts;
        draw();
        if (item) {
          toast(alertText(item, ru));
          newItems.style.display = "flex";
          newItems.textContent = L(
            "Жаңа өзгерістер • Панельді жаңарту",
            "Есть изменения • Обновить панель",
          );
        }
      }
    } catch (e) {
      if (box.isConnected) status.textContent = e.message;
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(poll, 10000);
  const stopLocal = () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", poll);
    navigator.serviceWorker?.removeEventListener("message", poll);
    manifest.remove();
    if (stop === stopLocal) document.title = title;
  };
  stop = stopLocal;
  document.addEventListener("visibilitychange", poll);
  navigator.serviceWorker?.addEventListener("message", poll);
}
