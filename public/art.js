const tau = Math.PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
function rng(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function circle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function glow(c, x, y, r, color) {
  let g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  circle(c, x, y, r, g);
}
function poly(c, a, color) {
  c.fillStyle = color;
  c.beginPath();
  for (const p of a) c.lineTo(...p);
  c.closePath();
  c.fill();
}
function star(c, x, y, r, n = 5, color = "#ffe29a") {
  let p = [];
  for (let i = 0; i < n * 2; i++) {
    let a = (i * Math.PI) / n,
      l = i % 2 ? r * 0.41 : r;
    p.push([x + l * sin(a), y - l * cos(a)]);
  }
  poly(c, p, color);
}
const sky = document.querySelector("#sky"),
  ctx = sky.getContext("2d");
let landscape = new Image(),
  flakes = [],
  w,
  h;
function winter() {
  w = sky.width = innerWidth;
  h = sky.height = innerHeight;
  landscape = document.createElement("canvas");
  landscape.width = w;
  landscape.height = h;
  const c = landscape.getContext("2d"),
    R = rng(45);
  for (let i = 0; i < w * 0.38; i++) {
    let x = R() * w,
      y = R() * h * 0.8;
    if (i % 17 === 0) star(c, x, y, 2 + R() * 3, 4, "#fff6ce");
    else circle(c, x, y, R() * 1.2, "#d9ffff88");
  }
  for (let layer = 0; layer < 3; layer++) {
    let base = h * (0.78 + layer * 0.09);
    for (let x = -20; x < w + 30; x += 3) {
      let y = base + sin(x * 0.009 + layer) * 22 + sin(x * 0.024) * 6;
      c.fillStyle = ["#143652", "#245073", "#41789c"][layer];
      c.fillRect(x, y, 4, h);
      if (R() < 0.51) {
        let s = 10 + R() * (layer + 1) * 21;
        for (let j = 0; j < 5; j++) {
          let a = s * (0.1 + j * 0.035),
            b = y - s + j * s * 0.16;
          poly(
            c,
            [
              [x - a, b + s * 0.42],
              [x, b],
              [x + a, b + s * 0.42],
            ],
            ["#14324b", "#153750", "#0a2840"][layer],
          );
        }
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = ((i + 0.15) * w) / 8.8,
      y = h * 0.93 + sin(i * 2) * 14,
      s = 15 + R() * 24;
    c.fillStyle = "#142134";
    c.fillRect(x - s, y - s, s * 2, s);
    poly(
      c,
      [
        [x - s * 1.27, y - s],
        [x, y - s * 1.94],
        [x + s * 1.27, y - s],
      ],
      "#94c9df",
    );
    for (let k = -1; k <= 1; k++) {
      c.fillStyle = "#ffc475";
      c.fillRect(x + k * s * 0.55 - 3, y - s * 0.73, 6, 10);
      glow(c, x + k * s * 0.55, y - s * 0.57, 21, "#ffaf46bb");
    }
  }
  for (let x = 0; x < w; x++) {
    c.fillStyle = "#75accb";
    c.fillRect(x, h * 0.965 + sin(x * 0.01) * 12, 1, h);
  }
  flakes = Array.from({ length: Math.floor(w / 6) }, () => [
    R() * w,
    R() * h,
    R() * 1.8 + 0.35,
  ]);
}
winter();
addEventListener("resize", winter);
let last = 0;
function snow(t) {
  if (t - last > 40 || !last) {
    last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(landscape, 0, 0);
    for (let [x, y, r] of flakes)
      circle(
        ctx,
        x + 18 * sin(t * 0.0006 + y),
        (y + t * r * 0.022) % h,
        r,
        "#ffffff88",
      );
  }
  if (!reduce) requestAnimationFrame(snow);
}
snow(0);
export function tree(canvas, style, wishes, select) {
  let angle = 0,
    scale = 1,
    points = [],
    c = canvas.getContext("2d"),
    lights = [],
    base = document.createElement("canvas");
  canvas.width = base.width = 1000;
  canvas.height = base.height = 1200;
  let a = base.getContext("2d");
  a.scale(2, 2);
  c.scale(2, 2);
  const hue = [161, 188, 337, 209, 41][style];
  function draw() {
    a.clearRect(0, 0, 500, 600);
    lights = [];
    points = [];
    let R = rng(2027);
    a.save();
    a.translate(250, 310);
    a.scale(scale, scale);
    a.translate(-250, -310);
    glow(a, 250, 300, 245, "#86f9d344");
    a.save();
    a.translate(250, 527);
    a.scale(1, 0.22);
    glow(a, 0, 0, 247, "#020e21");
    a.restore();
    a.fillStyle = "#63352c";
    a.fillRect(231, 448, 38, 78);
    let branches = [];
    for (let j = 0; j < 25; j++) {
      let f = j / 24,
        dep = 20 + f * 179 - ((j + 1) % 3) * 5;
      for (let k = 0; k < 18; k++) {
        let theta = (k * tau) / 18 + j * 2.4 + angle,
          l = dep * (0.79 + 0.25 * R()),
          z = l * cos(theta);
        branches.push({
          x: 250 + l * sin(theta),
          y: 77 + f * 393 + z * 0.19,
          z,
          l,
          seed: R() * 99999,
        });
      }
    }
    branches.sort((p, q) => p.z - q.z);
    for (let b of branches) {
      let r = rng(b.seed),
        dx = b.x - 250,
        dy = b.y - 69 - (b.l - 15) * 1.97;
      for (let i = 0; i < 13; i++) {
        let t = i / 13,
          x = 250 + dx * t,
          y = b.y - dy * (1 - t) - 12 * sin(t * 3.1),
          wide = (1.25 - t) * 15 + 4;
        let light = 9 + 11 * t + 6 * r() + b.z * 0.035 + (style ? 16 : 0);
        poly(
          a,
          [
            [x - wide, y - 6],
            [x + wide, y + 5],
            [x + dx * 0.16, y + 19],
          ],
          "hsl(" + hue + ",57%," + light + "%)",
        );
        for (let k = 0; k < 10; k++) {
          let vx = (r() - 0.5) * wide * 2,
            vy = 5 + r() * 15;
          a.strokeStyle =
            "hsl(" + (hue + r() * 15) + ",48%," + (light + r() * 17) + "%)";
          a.lineWidth = r() * 1.5 + 0.45;
          a.beginPath();
          a.moveTo(x, y);
          a.lineTo(x + vx + dx * 0.035, y + vy);
          a.stroke();
        }
        if ((style === 1 || r() < 0.12) && i >= 10)
          circle(a, x, y, 2 + r() * 4, "#daffff99");
      }
    }
    for (let i = 0; i < (wishes?.length >= 5 ? 320 : 250); i++) {
      let f = i / (wishes?.length >= 5 ? 320 : 250),
        theta = i * 0.15 + angle;
      if (cos(theta) < -0.12) continue;
      let x = 250 + (19 + f * 181) * sin(theta),
        y = 97 + f * 386 + cos(theta) * (14 + f * 23);
      lights.push([x, y]);
      glow(a, x, y, 14, "#ffb231ee");
      circle(a, x, y, 2.3, "#fff5b1");
    }
    let list =
      wishes === null
        ? Array.from({ length: 33 }, (_, i) => ({
            toy: [0, 5, 0, 1, 5][i % 5],
          }))
        : wishes;
    let total = Math.min(list.length, 100);
    for (let i = 0; i < total; i++) {
      let f = Math.sqrt((i + 0.7) / total),
        theta = angle + i * 2.4;
      let x = 250 + (8 + f * 158) * sin(theta),
        y = 88 + f * 379 + cos(theta) * 12;
      let item = list[i],
        r = total > 50 ? 8 : 10 + (i % 3) * 1.65;
      let color = [
        "#e31f41",
        "#3186df",
        "#34b47f",
        "#ea5566",
        "#ff3772",
        "#ffb22f",
        "#dc8046",
        "#66ddfd",
        "#ce3960",
        "#ffd338",
      ][item.toy];
      glow(a, x, y, r * 1.8, "#0c101cff");
      a.fillStyle = "#f8ce81";
      a.fillRect(x - 3, y - r - 4, 6, 6);
      let g = a.createRadialGradient(x - r * 0.38, y - r * 0.45, 1, x, y, r);
      g.addColorStop(0, "#fff8de");
      g.addColorStop(0.36, color);
      g.addColorStop(0.76, color);
      g.addColorStop(1, "#541b34");
      circle(a, x, y, r, g);
      if (item.toy >= 3 && wishes !== null) {
        a.font = "17px sans-serif";
        a.textAlign = "center";
        a.fillText(
          ["", "", "", "🍬", "❤", "⭐", "🧸", "💎", "🎁", "👑"][item.toy],
          x,
          y + 6,
        );
      }
      points.push({
        x: 250 + (x - 250) * scale,
        y: 310 + (y - 310) * scale,
        item,
      });
    }
    glow(a, 250, 59, 63, "#ffbe37");
    star(a, 250, 59, wishes?.length >= 10 ? 45 : 36);
    star(a, 250, 59, 25, 5, "#fffbd3");
    for (let [x, y, s, col] of [
      [157, 536, 52, "#aa1939"],
      [303, 535, 63, "#ba2540"],
      [205, 553, 39, "#007b72"],
      [351, 552, 38, "#e59236"],
      [265, 566, 45, "#db3542"],
    ]) {
      a.fillStyle = col;
      a.fillRect(x - s / 2, y - s, s, s);
      a.fillStyle = "#36012255";
      a.fillRect(x - s / 2, y - s * 0.8, s, 5);
      a.fillStyle = col;
      a.fillRect(x - s * 0.56, y - s, s * 1.12, s * 0.2);
      a.fillStyle = "#ffd884";
      a.fillRect(x - 4, y - s, 8, s);
      a.strokeStyle = "#ffd884";
      a.lineWidth = 3;
      for (let d of [-1, 1]) {
        a.beginPath();
        a.ellipse(x + d * 8, y - s - 5, 10, 5, d * -0.55, 0, tau);
        a.stroke();
      }
    }
    a.restore();
    paint(0);
  }
  function paint(t) {
    c.clearRect(0, 0, 500, 600);
    c.drawImage(base, 0, 0, 500, 600);
    lights.forEach(([x, y], i) => {
      if (sin(i * 33 + t * 0.003) > 0.7)
        star(
          c,
          250 + (x - 250) * scale,
          310 + (y - 310) * scale,
          5 + sin(t * 0.005 + i) * 3,
          4,
          "#fffde3",
        );
    });
  }
  let prev = 0;
  function animate(t) {
    if (!canvas.isConnected || reduce) return;
    if (t - prev > 80) {
      paint(t);
      prev = t;
    }
    requestAnimationFrame(animate);
  }
  let start,
    init,
    moved = false,
    frame;
  canvas.onpointerdown = (e) => {
    start = e.clientX;
    init = angle;
    moved = false;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (start == null || Math.abs(e.clientX - start) < 5) return;
    moved = true;
    angle = init + (e.clientX - start) * 0.012;
    if (!frame)
      frame = requestAnimationFrame(() => {
        draw();
        frame = null;
      });
  };
  canvas.onpointercancel = () => (start = null);
  canvas.onpointerup = (e) => {
    start = null;
    if (moved || !select) return;
    const rect = canvas.getBoundingClientRect();
    let p = points
      .slice()
      .reverse()
      .find(
        (p) =>
          Math.hypot(
            ((e.clientX - rect.left) * 500) / rect.width - p.x,
            ((e.clientY - rect.top) * 600) / rect.height - p.y,
          ) < 23,
      );
    if (p) select(p.item);
  };
  canvas.ondblclick = () => {
    scale = scale === 1 ? 1.21 : 1;
    draw();
  };
  draw();
  requestAnimationFrame(animate);
}
export function burst() {
  if (reduce) return;
  for (let i = 0; i < 48; i++) {
    let el = document.createElement("i");
    el.className = "spark";
    el.style.background = ["#ffe794", "#ff5073", "#5affdd"][i % 3];
    document.body.append(el);
    let r = Math.random() * 42 + 6;
    el.animate(
      [
        { transform: "scale(1)" },
        {
          opacity: 0,
          transform:
            "translate(" +
            r * cos(i) +
            "vw," +
            r * sin(i) +
            "vh) rotate(460deg)",
        },
      ],
      { duration: 1200, easing: "ease-out" },
    ).onfinish = () => el.remove();
  }
}
