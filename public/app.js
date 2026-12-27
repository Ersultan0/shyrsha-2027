import { attachAlerts } from "./alerts.js";
import { tree, burst } from "./art.js";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog"),
  ru = localStorage.lang === "ru",
  L = (k, r) => (ru ? r : k);
document.documentElement.lang = ru ? "ru" : "kk";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = ["🔴", "🔵", "🟢", "🍬", "❤️", "⭐", "🧸", "💎", "🎁", "👑"],
  styles = ["Classic", "Snow", "Pink", "Crystal", "Royal Gold"];
const create = L("Өз шыршамды жасау", "Создать свою ёлку"),
  login = L("Кіру", "Войти"),
  register = L("Тіркелу", "Регистрация"),
  profile = L("Кабинет", "Кабинет"),
  sendWish = L("Тілек қалдыру", "Оставить пожелание"),
  pay = L("Төлем", "Оплата"),
  back = L("Шыршаға оралу", "Вернуться к ёлке"),
  save = L("Сақтау", "Сохранить"),
  nameLabel = L("Атың", "Имя"),
  pwd = L("Құпиясөз", "Пароль"),
  anon = L("Аноним", "Аноним");
const btn = (a, t, cl = "") =>
    '<button type="button" data-act="' +
    esc(a) +
    '" class="' +
    cl +
    '">' +
    t +
    "</button>",
  go = (p, t, c) => btn("/" + p, t, c),
  field = (n, t, type = "text", v = "", attrs = "required") =>
    "<label>" +
    t +
    '<input name="' +
    n +
    '" type="' +
    type +
    '" value="' +
    esc(v) +
    '" ' +
    attrs +
    "></label>",
  submit = (t) =>
    '<div class="error" role="alert"></div><button class="gold">' +
    t +
    "</button>",
  panel = (title, body, cls = "") =>
    '<section class="panel ' +
    cls +
    '"><h2>' +
    title +
    '</h2><div class="stack">' +
    body +
    "</div></section>";
const money = (v) => (v ? v + " ₸" : L("Тегін", "Бесплатно")),
  date = (t) =>
    new Date(t).toLocaleString("ru-KZ", { timeZone: "Asia/Almaty" }),
  url = (id) => location.origin + "/tree/" + id;
const errors = {
  auth: L("Кіру деректерін тексер", "Проверьте данные для входа"),
  invalid: L("Енгізілген деректерді тексер", "Проверьте поля"),
  closed: L("Шырша қолжетімсіз", "Ёлка недоступна"),
  exists: L(
    "Бұрын тіркелген немесе өзгертілген",
    "Уже существует или изменено",
  ),
  limit: L("10 минуттан кейін қайтала", "Повторите через 10 минут"),
  media: L(
    "Файл жарамсыз немесе тым үлкен",
    "Файл слишком большой или не поддерживается",
  ),
  price: L("Баға өзгерді. Бетті жаңарт", "Цена изменилась. Обновите страницу"),
  phone: L("Телефон нөмірін тексер", "Проверьте номер телефона"),
  blocked: L("Аккаунт бұғатталған", "Аккаунт заблокирован"),
};
let me,
  view,
  adminData,
  offset = 0,
  notice,
  selection = 0,
  upload = "",
  record,
  opened = false;
async function api(path, data = {}) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  if (!res.ok)
    throw Error(
      errors[body.error] || L("Сервермен байланыс қатесі", "Ошибка сервера"),
    );
  return body;
}
function toast(text) {
  $("aside").textContent = text;
  clearTimeout(notice);
  notice = setTimeout(() => ($("aside").textContent = ""), 4000);
}
function popup(title, html) {
  modal.innerHTML =
    btn("close", "×", "close") +
    "<h2>" +
    title +
    '</h2><div class="stack">' +
    html +
    "</div>";
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function fail(e) {
  const box = modal.open ? $("dialog .error") : $("main .error");
  if (box) box.textContent = e.message;
  else if (modal.open) {
    const p = document.createElement("p");
    p.className = "error";
    p.textContent = e.message;
    modal.append(p);
  } else toast(e.message);
}
function navigate(p) {
  history.pushState(null, "", p);
  scrollTo(0, 0);
  return render();
}
window.onpopstate = () => render();
function timer() {
  return '<div class="timer"></div>';
}
function tick() {
  let secs = Math.max(0, Math.ceil((me.newYear - Date.now() - offset) / 1000));
  const tm = $(".timer");
  if (tm)
    tm.innerHTML = secs
      ? [
          Math.floor(secs / 86400),
          Math.floor(secs / 3600) % 24,
          Math.floor(secs / 60) % 60,
          secs % 60,
        ]
          .map(
            (v, i) =>
              "<div><b>" +
              String(v).padStart(2, "0") +
              "</b><small>" +
              L(
                ["күн", "сағат", "минут", "секунд"][i],
                ["дней", "часов", "минут", "секунд"][i],
              ) +
              "</small></div>",
          )
          .join("<span>:</span>")
      : "<em>" + L("Жаңа жылыңмен!", "С Новым годом!") + "</em>";
  for (const el of document.querySelectorAll("[data-until]")) {
    let n = Math.max(
      0,
      Math.ceil((+el.dataset.until - Date.now() - offset) / 1000),
    );
    el.textContent = [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
      .map((v) => String(v).padStart(2, "0"))
      .join(":");
  }
  if (!secs && !opened) {
    opened = true;
    burst();
  }
}
setInterval(() => {
  if (me) tick();
}, 1000);
const scene =
  '<div class="scene"><canvas class="pine" aria-label="Shyrsha"></canvas><div class="hint">↔ ' +
  L("Айналдыру үшін сырғыт", "Проведите, чтобы повернуть") +
  "</div></div>";
function home() {
  main.innerHTML =
    '<section class="hero"><div class="copy"><div class="kicker">✦ &nbsp; ' +
    L("Жаңа жыл", "Новый год") +
    " • 2027</div><h1>" +
    L(
      "Сенің шыршаң.<br><em>Құпия тілектер.</em>",
      "Твоя ёлка.<br><em>Тайные желания.</em>",
    ) +
    "</h1><p>" +
    L(
      "Шыршаңды достарыңа жібер. Тілектерді бірден оқы. Оларды тек сен көресің.",
      "Поделись ёлкой с друзьями. Читай пожелания сразу. Они видны только тебе.",
    ) +
    "</p>" +
    timer() +
    '<div class="actions">' +
    btn(
      "start",
      me.tree ? L("Менің шыршам", "Моя ёлка") : create + " &nbsp; →",
      "gold",
    ) +
    btn("how", L("Қалай жұмыс істейді?", "Как это работает?"), "link") +
    "</div></div>" +
    scene +
    "</section>";
  tree($(".pine"), 0, null);
}
function auth(type) {
  let reg = type === "register",
    admin = type === "admin-login";
  main.innerHTML = panel(
    admin ? "Shyrsha Admin" : reg ? register : login,
    '<form id="' +
      type +
      '">' +
      (reg
        ? field("name", nameLabel, "text", "", 'required maxlength="36"')
        : "") +
      (admin
        ? ""
        : field(
            "phone",
            L("Телефон нөмірі", "Телефон"),
            "tel",
            "",
            'required placeholder="+7 700 000 00 00" autocomplete="tel"',
          )) +
      field(
        "password",
        pwd + (admin ? " (10+)" : " (8+)"),
        "password",
        "",
        admin
          ? 'required minlength="10" maxlength="128"'
          : 'required minlength="8" maxlength="128"',
      ) +
      (reg
        ? field(
            "repeat",
            L("Құпиясөзді қайтала", "Повтори пароль"),
            "password",
          ) +
          "<small>" +
          L(
            "Тіркелу тегін. Шырша жасау — ақылы қызмет. Атың шыршада көрсетіледі.",
            "Регистрация бесплатна. Создание ёлки платное. Имя будет видно гостям.",
          ) +
          "</small>"
        : admin
          ? ""
          : '<label class="check"><input type="checkbox" name="remember">' +
            L("Мені есте сақтау", "Запомнить меня") +
            "</label>") +
      submit(reg ? register : login) +
      "</form>" +
      (admin
        ? ""
        : go(reg ? "login" : "register", reg ? login : register, "link")),
  );
}
function design() {
  main.innerHTML =
    '<div class="split">' +
    scene +
    panel(
      L("Шыршаңды таңда", "Выбери ёлку"),
      styles
        .map((s, i) =>
          btn(
            "design:" + i,
            s + " · " + money(me.prices[i]),
            selection === i ? "selected" : "",
          ),
        )
        .join("") +
        "<p>" +
        L("Бірден ашылады. Төлем мерзімі — ", "Доступ сразу. На оплату — ") +
        me.hours +
        L(" сағат.", " ч.") +
        "</p>" +
        btn("buy", create + " · " + money(me.prices[selection]), "gold"),
    ) +
    "</div>";
  tree($(".pine"), selection, null);
}
function status(o) {
  const late = o.state === "pending" && o.deadline < Date.now() + offset;
  return (
    "<em>" +
    {
      paid: L("Расталды", "Подтверждено"),
      review: L("Тексерілуде", "На проверке"),
      rejected: L("Қабылданбады", "Отклонено"),
      pending: late
        ? L("Мерзімі өтті", "Срок истёк")
        : L("Төлем күтілуде", "Ожидает оплаты"),
    }[o.state] +
    "</em>" +
    (!late && o.state === "pending"
      ? ' · <b data-until="' + o.deadline + '"></b>'
      : "")
  );
}
function payment(o) {
  return (
    '<div class="line stack"><strong>' +
    (o.kind === "tree" ? L("Шырша", "Ёлка") : L("Тілек", "Пожелание")) +
    " · " +
    money(o.amount) +
    " · #" +
    o.id.slice(0, 8) +
    "</strong><div>" +
    status(o) +
    "</div>" +
    (["pending", "rejected"].includes(o.state) ? btn("pay:" + o.id, pay) : "") +
    "</div>"
  );
}
function account() {
  main.innerHTML = panel(
    esc(me.user.name),
    btn("start", me.tree ? L("Менің шыршам", "Моя ёлка") : create, "gold") +
      (me.tree ? btn("share", L("Сілтемені бөлісу", "Поделиться")) : "") +
      me.orders
        .filter((o) => o.amount)
        .map(payment)
        .join("") +
      "<details><summary>" +
      L("Профильді өзгерту", "Изменить профиль") +
      '</summary><form id="profile">' +
      field("name", nameLabel, "text", me.user.name) +
      field(
        "old",
        L("Қазіргі құпиясөз", "Текущий пароль"),
        "password",
        "",
        "",
      ) +
      field(
        "password",
        L("Жаңа құпиясөз", "Новый пароль"),
        "password",
        "",
        'minlength="8"',
      ) +
      submit(save) +
      "</form></details>" +
      btn("logout", L("Шығу", "Выйти")),
  );
}
let checking = false;
async function refreshInbox() {
  const current = view;
  if (checking || document.hidden || modal.open || !current?.unlocked) return;
  checking = true;
  try {
    const next = await api("tree", { tree: current.id });
    if (current !== view || modal.open) return;
    if (!next.unlocked) {
      await render();
      return;
    }
    if (JSON.stringify(next.wishes) !== JSON.stringify(current.wishes)) {
      await showTree(current.id, next);
      tick();
      toast(L("Тілектер жаңарды", "Пожелания обновлены"));
    }
  } catch {
    if (view === current && navigator.onLine) await render();
  } finally {
    checking = false;
  }
}
setInterval(refreshInbox, 5000);
document.addEventListener("visibilitychange", refreshInbox);
modal.addEventListener("close", refreshInbox);
async function showTree(id, next) {
  view = next || (await api("tree", { tree: id }));
  const mine = me.tree?.id === id,
    w = view.wishes;
  const title = esc(view.name) + L(" · Шырша", " · Ёлка");
  main.innerHTML =
    '<div class="split"><div class="scene"><h2>' +
    title +
    "</h2>" +
    timer() +
    scene +
    "</div>" +
    panel(
      "✦ " + w.length + L(" тілек", " пожеланий"),
      (mine ? payment(me.orders.find((o) => o.id === id)) : "") +
        (view.unlocked
          ? btn("print", L("PDF ретінде сақтау", "Сохранить PDF"))
          : "<p>" +
            L(
              "Тілектерді тек шырша иесі бірден оқи алады.",
              "Владелец сразу увидит пожелание. Другим гостям видны только имена и игрушки.",
            ) +
            "</p>") +
        '<div class="names">' +
        (w
          .map((v, i) =>
            btn(
              "letter:" + i,
              icons[v.toy] +
                " " +
                esc(v.author) +
                (view.unlocked ? "<br>" + esc(v.content) : ""),
            ),
          )
          .join("") ||
          "<small>" +
            L(
              "Алғашқы тілекке орын дайын!",
              "Здесь появится первое пожелание!",
            ) +
            "</small>") +
        '</div><div class="bar">' +
        (mine
          ? btn("share", L("Достарға жіберу", "Поделиться"), "gold")
          : btn("wish", sendWish, "gold") + btn("start", create)) +
        "</div>",
    ) +
    "</div>";
  tree($(".pine"), w.length >= 50 ? 4 : view.style, w, letter);
  if (w.length >= 30) main.classList.add("aurora");
}
async function letter(v) {
  popup(
    icons[v.toy] + " " + esc(v.author),
    view.unlocked
      ? '<div class="letter">' + esc(v.content) + '</div><div id="file"></div>'
      : btn("close", back),
  );
  if (v.attachment) {
    let { data } = await api("media", { tree: view.id, id: v.id });
    if ($("#file"))
      $("#file").innerHTML = data.startsWith("data:image")
        ? '<img alt="" src="' + esc(data) + '">'
        : '<audio controls src="' + esc(data) + '"></audio>';
  }
}
function share() {
  let u = url(me.tree.id);
  popup(
    L("Достарыңа жібер", "Поделись с друзьями"),
    '<input readonly value="' +
      esc(u) +
      '">' +
      btn("copy", L("Сілтемені көшіру", "Скопировать ссылку"), "gold") +
      '<a class="btn" href="https://wa.me/?text=' +
      encodeURIComponent(
        L("Шыршама тілек қалдыр! 🎄 ", "Оставь пожелание на моей ёлке! 🎄 ") +
          u,
      ) +
      '" target="_blank" rel="noopener">WhatsApp</a>' +
      btn("story", "Instagram Stories ↗"),
  );
}
async function story() {
  let c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1920;
  let a = c.getContext("2d");
  let g = a.createLinearGradient(0, 0, 0, 1920);
  g.addColorStop(0, "#041429");
  g.addColorStop(1, "#176261");
  a.fillStyle = g;
  a.fillRect(0, 0, 1080, 1920);
  a.textAlign = "center";
  a.fillStyle = "#ffe1a0";
  a.font = "bold 68px Georgia";
  a.fillText("Shyrsha • 2027", 540, 230);
  a.fillText(me.user.name, 540, 355, 940);
  let p = document.createElement("canvas");
  tree(p, me.tree.style, null);
  a.drawImage(p, 40, 385);
  a.font = "52px system-ui";
  a.fillText(L("Маған тілек қалдыр!", "Оставь мне пожелание!"), 540, 1640);
  c.toBlob(async (blob) => {
    const file = new File([blob], "shyrsha.png", { type: blob.type });
    if (navigator.canShare?.({ files: [file] }))
      await navigator
        .share({ files: [file], text: url(me.tree.id) })
        .catch(() => {});
    else {
      const a = document.createElement("a");
      a.download = file.name;
      a.href = URL.createObjectURL(file);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  });
}
let toy = 0;
function amount() {
  return (
    me.prices[5 + toy] +
    (upload ? me.prices[upload.startsWith("data:image") ? 15 : 16] : 0)
  );
}
function total() {
  if ($("#wish button.gold"))
    $("#wish button.gold").textContent =
      L("Жіберу", "Отправить") + " · " + money(amount());
}
function compose() {
  toy = 0;
  upload = "";
  popup(
    sendWish,
    '<form id="wish">' +
      field(
        "author",
        nameLabel,
        "text",
        me.user?.name,
        'maxlength="36" required',
      ) +
      '<label class="check"><input type="checkbox" name="anon">' +
      L("Анонимді жіберу", "Отправить анонимно") +
      '</label><textarea name="content" required maxlength="1500" placeholder="' +
      L("Құпия тілегің…", "Тайное пожелание…") +
      '"></textarea><div class="options">' +
      icons
        .map((v, i) =>
          btn(
            "toy:" + i,
            v + "<small>" + money(me.prices[5 + i]) + "</small>",
            i ? "" : "selected",
          ),
        )
        .join("") +
      "</div><small>" +
      L("Қаласаң, бір тіркеме қос", "Можно добавить одно вложение") +
      '</small><div class="tools">' +
      btn("photo", "📷 " + money(me.prices[15])) +
      btn("voice", "🎙 " + money(me.prices[16])) +
      '</div><input hidden type="file" accept="image/*" id="photo"><div id="preview"></div>' +
      submit("") +
      "</form>",
  );
  $("#wish").anon.onchange = (e) =>
    ($("#wish").author.disabled = e.target.checked);
  $("#photo").onchange = async (e) => {
    try {
      let f = e.target.files[0];
      if (!f) return;
      let img = await createImageBitmap(f),
        c = document.createElement("canvas"),
        s = Math.min(1, 900 / Math.max(img.width, img.height));
      c.width = img.width * s;
      c.height = img.height * s;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      preview(c.toDataURL("image/jpeg", 0.73));
    } catch {
      fail(Error(errors.media));
    }
  };
  total();
}
function preview(data) {
  if (!$("#preview")) return;
  if (data.length > 769999) return fail(Error(errors.media));
  upload = data;
  $("#preview").innerHTML = data
    ? (data.startsWith("data:image")
        ? '<img src="' + data + '">'
        : '<audio controls src="' + data + '"></audio>') + btn("clear", "×")
    : "";
  total();
}
async function voice() {
  if (record?.state === "recording") {
    record.stop();
    return;
  }
  if (!window.MediaRecorder) throw Error(errors.media);
  let stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (!$("#wish")) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  let rec,
    parts = [];
  try {
    rec = record = new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  rec.ondataavailable = (e) => parts.push(e.data);
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (!$("#wish") || rec !== record) return;
    const reader = new FileReader();
    reader.onload = () => preview(reader.result);
    reader.readAsDataURL(new Blob(parts, { type: rec.mimeType.split(";")[0] }));
    $("[data-act=voice]").textContent = "🎙 " + money(me.prices[16]);
    $("#wish .gold").disabled = false;
  };
  rec.start();
  $("#wish .gold").disabled = true;
  $("[data-act=voice]").textContent = "◼ Stop · 25s";
  setTimeout(() => {
    if (rec.state === "recording") rec.stop();
  }, 25000);
}
modal.onclose = () => {
  if (modal.open) return;
  if (record?.state === "recording") record.stop();
  modal.innerHTML = "";
};
function payBox(id) {
  const o = me.orders.find((x) => x.id === id);
  popup(
    pay + " · " + money(o.amount),
    '<div class="letter">' +
      esc(
        me.details ||
          L("Төлем деректері әлі енгізілмеді.", "Реквизиты пока не настроены."),
      ) +
      "</div><div>" +
      status(o) +
      "</div>" +
      (me.details
        ? '<form id="pay"><input type="hidden" name="id" value="' +
          id +
          '">' +
          field("payer", L("Аударушының аты-жөні", "Имя отправителя")) +
          field(
            "time",
            L("Аударым уақыты (Қазақстан)", "Время перевода (Казахстан)"),
            "datetime-local",
            new Date(Date.now() + offset + 18000000).toISOString().slice(0, 16),
          ) +
          submit(L("Төледім", "Я оплатил")) +
          "</form>"
        : ""),
  );
}
async function dashboard() {
  adminData = await api("admin");
  const { users, orders, cfg, count, logs } = adminData,
    review = orders.filter((o) => o.state === "review").length;
  main.innerHTML = panel(
    "Shyrsha Admin",
    '<div class="cards"><div class="line">👥 ' +
      users.length +
      " · 🎄 " +
      users.filter((u) => u.tree).length +
      " · 💌 " +
      count +
      '</div><div class="line">⏳ ' +
      review +
      " · " +
      L("Түсім", "Выручка") +
      " " +
      orders.reduce((s, o) => s + (o.state === "paid" ? o.amount : 0), 0) +
      " ₸</div></div><div id='adminAlerts'></div><details><summary>" +
      L("Баптаулар мен бағалар", "Настройки и цены") +
      '</summary><form id="settings"><label>' +
      L("Төлем деректері", "Реквизиты") +
      '<textarea name="details" maxlength="300">' +
      esc(cfg.details) +
      "</textarea></label>" +
      field(
        "hours",
        L("Сағат", "Часы"),
        "number",
        cfg.hours,
        'min="1" max="72" required',
      ) +
      '<div class="cards">' +
      [...styles, ...icons, "📷", "🎙"]
        .map((v, i) =>
          field(
            "p" + i,
            v,
            "number",
            cfg.prices[i],
            i ? 'required min="0" max="300"' : "readonly",
          ),
        )
        .join("") +
      "</div>" +
      submit(save) +
      "</form></details><details><summary>" +
      L("Адамдар мен шыршалар", "Люди и ёлки") +
      '</summary><div class="cards">' +
      users
        .map(
          (u) =>
            '<div class="line">' +
            esc(u.name) +
            " · " +
            esc(u.phone) +
            '<div class="tools">' +
            btn("block:" + u.id, "👤 " + (u.blocked ? "🔓" : "🔒")) +
            (u.tree
              ? btn("lock:" + u.tree, "🎄 " + (u.locked ? "🔓" : "🔒"))
              : "") +
            "</div></div>",
        )
        .join("") +
      "</div></details><details><summary>" +
      L("Әрекеттер", "Журнал") +
      "</summary>" +
      logs
        .map(
          (l) =>
            "<small>" + date(l.created) + " " + esc(l.action) + "</small><br>",
        )
        .join("") +
      '</details><div class="row"><h3>' +
      pay +
      "</h3>" +
      btn("refresh", "↻") +
      '</div><input id="search" placeholder="' +
      L("Іздеу", "Поиск") +
      '"><div class="cards" id="orders"></div>' +
      btn("logout", L("Шығу", "Выйти")),
    "wide",
  );
  const list = () => {
    $("#orders").innerHTML = orders
      .filter((o) =>
        JSON.stringify(o)
          .toLowerCase()
          .includes($("#search").value.toLowerCase()),
      )
      .sort(
        (a, b) => Number(b.state === "review") - Number(a.state === "review"),
      )
      .map(
        (o) =>
          '<div class="line stack"><strong>' +
          esc(o.name) +
          " • " +
          (o.kind === "tree" ? "🎄" : "🎁") +
          " " +
          o.amount +
          " ₸</strong><small>#" +
          o.id.slice(0, 8) +
          " · " +
          date(o.created) +
          "</small><div>" +
          status(o) +
          "</div>" +
          esc(o.payer) +
          " " +
          esc(o.paidtime) +
          (o.state === "paid"
            ? ""
            : '<div class="tools">' +
              (o.state === "review"
                ? btn("paid:" + o.id, L("Растау", "Принять"), "gold") +
                  btn("rejected:" + o.id, L("Қабылдамау", "Отклонить"))
                : btn("gift:" + o.id, L("Тегін ашу", "Открыть бесплатно"))) +
              "</div>") +
          "</div>",
      )
      .join("");
  };
  attachAlerts({
    api,
    toast,
    date,
    rows: adminData.alerts,
    refresh: dashboard,
  });
  $("#search").oninput = list;
  list();
}
async function render() {
  try {
    if (modal.open) modal.close();
    main.classList.remove("aurora");
    view = null;
    me = await api("me");
    offset = me.now - Date.now();
    $("header").innerHTML =
      '<a class="brand" href="/"><svg viewBox="0 0 32 40" fill="#ffdb91"><path d="M16 1 26 15H22L29 25H24L32 35H18V39H14V35H0L8 25H3L10 15H6Z"/></svg>Shyrsha</a><nav>' +
      btn("lang", ru ? "ҚАЗ" : "РУС") +
      (me.admin
        ? go("admin", "Admin")
        : me.user
          ? go("profile", profile)
          : (me.orders.some((o) => o.amount && o.state !== "paid")
              ? go("payment", "₸")
              : "") + go("login", login)) +
      "</nav>";
    let [, p, id] = location.pathname.split("/");
    if (p === "tree") await showTree(id);
    else if (p === "admin") me.admin ? await dashboard() : auth("admin-login");
    else if (p === "profile" && me.user) account();
    else if (p === "payment")
      main.innerHTML = panel(
        pay,
        me.orders
          .filter((o) => o.amount)
          .map(payment)
          .join("") + go("", "Shyrsha"),
      );
    else if (p === "create" && me.user) {
      if (me.tree) return navigate("/tree/" + me.tree.id);
      design();
    } else if (["login", "register", "profile", "create"].includes(p))
      auth(p === "login" ? "login" : "register");
    else home();
    tick();
  } catch (e) {
    main.innerHTML = panel(
      esc(e.message),
      (me?.user ? go("profile", profile) : "") +
        go("", "Shyrsha") +
        btn("logout", L("Шығу", "Выйти")),
    );
  }
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  let [a, id] = el.dataset.act.split(":");
  try {
    if (a.startsWith("/")) return navigate(a);
    if (a === "start")
      return navigate(
        me.tree ? "/tree/" + me.tree.id : me.user ? "/create" : "/register",
      );
    if (a === "lang") {
      localStorage.lang = ru ? "kk" : "ru";
      location.reload();
    }
    if (a === "how")
      popup(
        L("Қалай жұмыс істейді?", "Как это работает?"),
        L(
          "① Тегін тіркеліп, ақылы шырша таңда.<br>② Сілтемені достарыңа тарат. Олар тіркелмей-ақ тегін тілек қалдырады.<br>③ Тілектерді келген бойда оқы. Оларды тек сен көресің.",
          "① Зарегистрируйся бесплатно и выбери платную ёлку.<br>② Отправь ссылку друзьям. Они могут бесплатно оставить пожелание без регистрации.<br>③ Читай пожелания сразу. Они видны только тебе.",
        ) + btn("start", create, "gold"),
      );
    if (a === "logout") {
      await api("logout");
      return navigate("/");
    }
    if (a === "close") modal.close();
    if (a === "design") {
      selection = +id;
      design();
    }
    if (a === "buy") {
      el.disabled = true;
      const r = await api("create", {
        style: selection,
        amount: me.prices[selection],
      });
      await navigate("/tree/" + r.id);
      burst();
      share();
    }
    if (a === "share") share();
    if (a === "copy") {
      await navigator.clipboard.writeText(url(me.tree.id));
      el.textContent = "✓ " + L("Көшірілді", "Скопировано");
    }
    if (a === "story") await story();
    if (a === "wish") compose();
    if (a === "toy") {
      toy = +id;
      $(".options .selected").classList.remove("selected");
      el.classList.add("selected");
      total();
    }
    if (a === "photo") $("#photo").click();
    if (a === "voice") await voice();
    if (a === "clear") preview("");
    if (a === "letter") await letter(view.wishes[+id]);
    if (a === "pay") payBox(id);
    if (a === "refresh") await dashboard();
    if (a === "print" && view.unlocked) {
      let d = document.createElement("div");
      d.innerHTML = view.wishes
        .map(
          (v) =>
            '<div class="line letter"><strong>' +
            esc(v.author) +
            "</strong><br>" +
            esc(v.content) +
            "</div>",
        )
        .join("");
      main.append(d);
      window.print();
      d.remove();
    }
    if (
      ["paid", "rejected", "gift", "block", "lock"].includes(a) &&
      confirm(el.textContent + "?")
    ) {
      await api(["block", "lock"].includes(a) ? "block" : "decision", {
        id,
        state: a,
        tree: a === "lock",
      });
      await dashboard();
    }
  } catch (err) {
    el.disabled = false;
    fail(err);
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  let f = e.target,
    b = Object.fromEntries(new FormData(f)),
    a = f.getAttribute("id"),
    button = f.querySelector(".gold");
  button.disabled = true;
  try {
    if (a === "register" && b.repeat !== b.password)
      throw Error(L("Құпиясөздер сәйкес емес", "Пароли не совпадают"));
    if (b.phone) {
      b.phone = b.phone.replace(/\D/g, "").replace(/^8(?=\d{10}$)/, "7");
      if (b.phone.length === 10) b.phone = "7" + b.phone;
    }
    if (a === "settings") {
      b.hours = +b.hours;
      b.prices = me.prices.map((_, i) => +b["p" + i]);
    }
    if (a === "wish" && record?.state === "recording") {
      button.disabled = true;
      return;
    }
    if (a === "wish") {
      b.author = b.anon ? anon : b.author;
      b.tree = view.id;
      b.toy = toy;
      b.amount = amount();
      b.data = upload;
    }
    let r = await api(a, b);
    if (a === "wish") {
      modal.close();
      let el = document.createElement("div");
      el.className = "fly";
      el.textContent = icons[toy];
      document.body.append(el);
      burst();
      setTimeout(() => el.remove(), 860);
      await render();
      popup(
        L("Тілегің жіберілді!", "Пожелание отправлено!"),
        "<p>" +
          L(
            "Енді достарыңнан құпия тілектер жина.",
            "Теперь собери тайные пожелания от друзей.",
          ) +
          "</p>" +
          btn("start", create, "gold") +
          (b.amount ? payment(me.orders.find((o) => o.id === r.id)) : "") +
          btn("close", back, "link"),
      );
      return;
    }
    if (a === "admin-login" || a === "settings") return navigate("/admin");
    if (a === "pay" || a === "profile") {
      await render();
      toast(
        a === "pay" ? L("Тексеруге жіберілді", "Отправлено на проверку") : "✓",
      );
      return;
    }
    await navigate("/create");
  } catch (err) {
    fail(err);
  } finally {
    button.disabled = false;
  }
});
render();
