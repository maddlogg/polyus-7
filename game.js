"use strict";
const $ = (id) => document.getElementById(id);
const nodes = [
  {
    name: "Генератор",
    x: -8,
    z: -0.5,
    a: Math.PI / 2,
    text: "В метели пропала группа геологов. Дизель работает на пределе. Остатка мощности хватит только на одну линию. Куда подать ток?",
    options: ["На прожекторы вдоль тропы", "На обогрев жилого блока"],
    result: [
      "Прожекторы прорезали метель. Теперь тропу видно с перевала.",
      "В жилом блоке снова тепло. Дежурная бригада останется здесь до утра.",
    ],
  },
  {
    name: "Радиорубка",
    x: 0,
    z: -8,
    a: 0,
    text: "На аварийной частоте слышен обрывок фразы «…видим огни…». Чтобы ответить, придётся прервать передачу сводки в центр.",
    options: ["Передать геологам координаты базы", "Завершить передачу сводки"],
    result: [
      "В наушниках два щелчка. Группа приняла координаты.",
      "Центр подтвердил приём и выслал запасной передатчик утренним рейсом.",
    ],
  },
  {
    name: "Локатор",
    x: 8,
    z: -0.5,
    a: -Math.PI / 2,
    text: "Отражение на краю радара движется к ущелью. Антенна обледенела. Ещё один оборот может повредить привод.",
    options: ["Проследить за группой", "Остановить антенну для отогрева"],
    result: [
      "Локатор засёк людей у восточного склона. Вы передали их позицию спасателям.",
      "Лёд оттаял. У станции снова есть исправный радар.",
    ],
  },
  {
    name: "Ангар",
    x: 0,
    z: 14.5,
    a: Math.PI,
    text: "У ворот стоит последний вездеход. В баке топлива ровно на один рейс. В ущелье ждут помощи, а на складе у озера остались бочки с дизелем.",
    options: ["Отправить экипаж в ущелье", "Пополнить запасы топлива"],
    result: [
      "Спасатели выехали к ущелью с термосами и тёплыми одеялами.",
      "К рассвету на станции будет недельный запас топлива.",
    ],
  },
];
const walls = [],
  pi = Math.PI,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
for (const n of nodes) {
  const u = Math.round(Math.sin(n.a)),
    v = Math.round(Math.cos(n.a));
  n.goal = { x: n.x + u * 2, z: n.z + v * 2 };
  walls.push({
    x: n.x - u * 3,
    z: n.z - v * 3,
    w: u ? 6.6 : 10,
    d: u ? 10 : 6.6,
  });
}
for (const [x, z] of [
  [-5.7, 4.6],
  [5.85, 4],
  [-4.7, -6],
  [5, -6],
  [-5, 13],
  [5, 13],
])
  walls.push({ x, z, w: 0.4, d: 0.4 });
for (const [x, z] of [
  [-6.4, 6],
  [-6.45, 7.65],
  [6.7, 5.25],
  [6.5, -8.7],
  [-7, -9],
  [-6.3, -14],
  [14, 14],
])
  walls.push({ x, z, w: 1.75, d: 1.55, type: "crate" });
const view = $("view"),
  panel = $("panel");
let world;
try {
  world = makeWorld(view, nodes, walls);
} catch (error) {
  $("loading").textContent =
    "Не удалось запустить 3D. Проверьте поддержку WebGL и аппаратное ускорение браузера.";
  throw error;
}
const player = { x: 0, z: 10.8, yaw: 0, pitch: 0.065 };
let progress = nodes.map(() => null),
  path = [],
  target = -1,
  near = -1,
  steps = 0,
  mode = "",
  active = -1;
const keys = new Set(),
  saveId = "polyus7:v1";
try {
  const a = JSON.parse(localStorage.getItem(saveId));
  if (
    Array.isArray(a) &&
    a.length === nodes.length &&
    a.every((k) => [null, 0, 1].includes(k))
  )
    progress = a;
} catch {}
function save() {
  try {
    localStorage.setItem(saveId, JSON.stringify(progress));
  } catch {}
  $("score").textContent = count() + "/" + nodes.length;
  $("steps").innerHTML = progress
    .map((k) => '<i class="' + (k == null ? "" : "yes") + '"></i>')
    .join("");
  pins.forEach((p, i) => p.classList.toggle("done", progress[i] != null));
}
const count = () => progress.filter((k) => k != null).length;
const pins = nodes.map((n, i) => {
  const p = document.createElement("button");
  p.className = "pin";
  p.innerHTML = "<i></i><span></span>";
  p.title = "Идти к узлу «" + n.name + "»";
  p.setAttribute("aria-label", p.title);
  p.onclick = () => go(i);
  $("markers").appendChild(p);
  return p;
});
save();
let audio,
  master,
  sound = false;
function tone(freq = 700, d = 0.12, level = 0.05) {
  if (!sound) return;
  const o = audio.createOscillator(),
    g = audio.createGain();
  o.frequency.value = freq;
  o.connect(g).connect(master);
  g.gain.setValueAtTime(level, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + d);
  o.start();
  o.stop(audio.currentTime + d);
}
$("sound").onclick = () => {
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.connect(audio.destination);
    const buf = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate),
      data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = Math.random() * 0.55 - 0.275;
    const wind = audio.createBufferSource(),
      filter = audio.createBiquadFilter();
    filter.frequency.value = 310;
    wind.buffer = buf;
    wind.loop = true;
    wind.connect(filter).connect(master);
    wind.start();
  }
  sound = !sound;
  audio.resume();
  master.gain.value = sound ? 1 : 0;
  tone();
  $("sound").title = sound ? "Выключить звук" : "Включить звук";
  $("sound").setAttribute("aria-label", $("sound").title);
  $("waves").setAttribute(
    "d",
    sound ? "M16 8Q20 12 16 16M19 5Q26 12 19 19" : "m16 10 5 5m0-5-5 5",
  );
};
function clear(x, z) {
  return (
    Math.abs(x) < 15.6 &&
    Math.abs(z) < 15.6 &&
    !walls.some(
      (b) =>
        Math.abs(x - b.x) < b.w / 2 + 0.39 &&
        Math.abs(z - b.z) < b.d / 2 + 0.39,
    )
  );
}
// Поиск пути по сетке 0,5 м. Движение по диагонали не проходит сквозь углы.
function route(goal) {
  const q = [],
    seen = new Set(),
    key = (x, z) => x * 128 + z;
  function add(x, z, parent) {
    const id = key(x, z);
    if (!seen.has(id) && clear(x, z)) {
      q.push({ x, z, parent });
      seen.add(id);
    }
  }
  const x = Math.round(player.x * 2) / 2,
    z = Math.round(player.z * 2) / 2;
  add(x, z, null);
  if (!q.length)
    for (const u of [-0.5, 0, 0.5])
      for (const v of [-0.5, 0, 0.5]) add(x + u, z + v, null);
  for (let i = 0; i < q.length; i++) {
    const p = q[i],
      x = p.x,
      z = p.z;
    if (dist(p, goal) < 0.38) {
      let out = [];
      for (let t = p; t; t = t.parent) out.push({ x: t.x, z: t.z });
      return out.reverse();
    }
    for (const u of [-0.5, 0, 0.5])
      for (const v of [-0.5, 0, 0.5]) {
        if (u && v && (!clear(x + u, z) || !clear(x, z + v))) continue;
        add(x + u, z + v, p);
      }
  }
  return [];
}
function halt() {
  target = -1;
  path = [];
}
function go(i) {
  stopMouseLook();
  closePanel();
  halt();
  if (dist(player, nodes[i]) < 3.4 && atFront(nodes[i])) {
    task(i);
    return;
  }
  path = route(nodes[i].goal);
  target = i;
  tone(490);
}
function atFront(n) {
  return (
    (player.x - n.x) * Math.sin(n.a) + (player.z - n.z) * Math.cos(n.a) > 0.1
  );
}
function closePanel() {
  panel.close();
  mode = "";
  active = -1;
  keys.clear();
}
function row(text, action, number = "", end = "", main = false) {
  const b = document.createElement("button");
  b.className = "row" + (main ? " primary" : "");
  b.innerHTML =
    (number ? "<b>" + number + "</b>" : "") +
    text +
    (end ? "<span>" + end + "</span>" : "");
  b.onclick = action;
  panel.appendChild(b);
}
function popup(type, section, title, text) {
  mode = type;
  keys.clear();
  halt();
  release();
  panel.innerHTML =
    '<button class="close" aria-label="Закрыть">×</button><small>' +
    section +
    '</small><h2 id="heading">' +
    title +
    "</h2>" +
    (text ? "<p>" + text + "</p>" : "");
  panel.firstChild.onclick = closePanel;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function task(i) {
  const n = nodes[i],
    ans = progress[i];
  active = i;
  tone(780);
  popup(
    "task",
    "УЗЕЛ 0" + (i + 1) + " / 04",
    n.name,
    ans == null ? n.text : n.result[ans],
  );
  if (ans == null)
    n.options.forEach((o, j) => row(o, () => choose(i, j), "0" + (j + 1), "→"));
  else
    row(
      count() === 4 ? "Итоги смены" : "Вернуться на станцию",
      count() === 4 ? finish : closePanel,
      "",
      "",
      true,
    );
}
function choose(i, j) {
  if (progress[i] != null) return;
  progress[i] = j;
  save();
  tone(1000, 0.25);
  task(i);
}
function finish() {
  const score = progress.filter((k) => k === 0).length;
  const endings = [
    [
      "Тихий эфир",
      "Станция пережила бурю без потерь оборудования. Геологи укрылись в ущелье. Утром поиски продолжит вертолёт.",
    ],
    [
      "До рассвета",
      "К утру геологи добрались до старой метеобудки. Станция готова принять спасателей и провести их к группе.",
    ],
    [
      "Огни в снегу",
      "На рассвете вся группа вернулась на базу. Дежурная бригада встретила людей горячим чаем. Связь со станцией стабильна.",
    ],
    [
      "Люди прежде всего",
      "Геологи добрались до станции до начала бурана. База перешла на резервное питание, но все в безопасности.",
    ],
  ];
  popup(
    "end",
    "СМЕНА ЗАВЕРШЕНА  /  04 ИЗ 04",
    ...endings[score === 0 ? 0 : score === 1 ? 1 : score === 2 ? 2 : 3],
  );
  row("Начать новую смену", restart, "", "", true);
  row("Остаться на базе", closePanel);
}
function restart() {
  popup(
    "reset",
    "ПОЛЮС-7",
    "Начать заново?",
    "Решения этой смены будут сброшены.",
  );
  row(
    "Новая смена",
    () => {
      progress.fill(null);
      save();
      Object.assign(player, { x: 0, z: 10.8, yaw: 0, pitch: 0.065 });
      closePanel();
    },
    "",
    "",
    true,
  );
  row("Отмена", closePanel);
}
function mapMenu() {
  popup(
    "map",
    "МАРШРУТ  /  " + count() + " ИЗ 4",
    "Узлы станции",
    "Выберите узел, чтобы дойти до него автоматически. Движение вручную отменит маршрут.",
  );
  nodes.forEach((n, i) =>
    row(
      n.name,
      () => go(i),
      "0" + (i + 1),
      progress[i] != null
        ? "✓ " + Math.round(dist(n, player)) + " м"
        : Math.round(dist(n, player)) + " м",
    ),
  );
  if (count() === 4) row("Итоги смены", finish, "", "", true);
}
function menu() {
  popup(
    "menu",
    "ПОЛЮС-7  /  НОЧНАЯ СМЕНА",
    "Пауза",
    "В метели пропали геологи. Проверьте четыре узла станции и решите, как помочь группе. Выбор сохраняется на этом устройстве.",
  );
  row("Продолжить", closePanel, "", "", true);
  row("Узлы станции", mapMenu, "", "M");
  if (count() === 4) row("Итоги смены", finish);
  row("Управление", () => {
    popup(
      "help",
      "ПОЛЮС-7",
      "Управление",
      "WASD или левый джойстик — ходьба. Shift — бег. Щёлкните по сцене и двигайте мышью для обзора. Esc вернёт курсор. На сенсорном экране проведите пальцем. Стрелки позволяют идти и поворачиваться.<br><br>Метка или M — маршрут. E — открыть узел рядом. Выберите ответ кнопкой 1 или 2. Esc при свободном курсоре — пауза или назад.",
    );
    row("Назад", menu);
  });
  row("Начать заново", restart);
}
$("menu").onclick = menu;
$("map").onclick = mapMenu;
$("objective").onclick = () => (count() === 4 ? finish() : mapMenu());
$("use").onclick = () => {
  if (target !== -1) halt();
  else if (near !== -1) task(near);
};
panel.oncancel = (e) => {
  e.preventDefault();
  closePanel();
};
panel.onclick = (e) => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closePanel();
  }
};
const moveCodes = [
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
];
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  const k = e.code;
  if (panel.open) {
    if (mode === "task" && ["Digit1", "Digit2"].includes(k))
      choose(active, Number(k.at(-1)) - 1);
    if (k === "KeyM" && mode === "map") closePanel();
    return;
  }
  if (k === "Escape") {
    e.preventDefault();
    if (mouseLook) stopMouseLook();
    else menu();
    return;
  }
  if (k === "KeyE" && near !== -1) {
    task(near);
    return;
  }
  if (k === "KeyM") {
    mapMenu();
    return;
  }
  if (moveCodes.includes(k)) {
    e.preventDefault();
    halt();
  }
  keys.add(k);
});
addEventListener("keyup", (e) => keys.delete(e.code));
let mouseLook = false,
  look = null,
  stick = null,
  sx = 0,
  sy = 0;
const clamp = (v, l, h) => Math.max(l, Math.min(v, h));
function stopMouseLook() {
  mouseLook = false;
  $("lookHint").textContent = "Клик для обзора";
  if (document.pointerLockElement === view) document.exitPointerLock();
}
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== view || !mouseLook) stopMouseLook();
});
view.onmousemove = (e) => {
  if (!mouseLook || panel.open) return;
  player.yaw += e.movementX * 0.0025;
  player.pitch = clamp(player.pitch - e.movementY * 0.0025, -1, 1.15);
};
function release() {
  stopMouseLook();
  look = stick = null;
  sx = sy = 0;
  $("stick").firstChild.style.transform = "";
}
addEventListener("blur", () => {
  keys.clear();
  release();
});
view.onpointerdown = (e) => {
  if (look || mouseLook || panel.open || e.button !== 0) return;
  halt();
  if (e.pointerType === "mouse") {
    mouseLook = true;
    $("lookHint").textContent = "Esc — курсор";
    // Без захвата курсора обзор работает в пределах окна.
    view.requestPointerLock?.()?.catch(() => {});
    return;
  }
  look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  view.setPointerCapture(e.pointerId);
};
view.onpointermove = (e) => {
  if (look?.id !== e.pointerId) return;
  player.yaw -= (e.clientX - look.x) * 0.005;
  player.pitch = clamp(player.pitch + (e.clientY - look.y) * 0.004, -1, 1.15);
  look.x = e.clientX;
  look.y = e.clientY;
};
view.onlostpointercapture = () => (look = null);
$("stick").onpointerdown = (e) => {
  halt();
  stick = e.pointerId;
  $("stick").setPointerCapture(stick);
  joystick(e);
};
function joystick(e) {
  if (stick !== e.pointerId) return;
  const r = $("stick").getBoundingClientRect(),
    x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - r.height / 2;
  const d = Math.max(32, Math.hypot(x, y));
  sx = x / d;
  sy = -y / d;
  $("stick").firstChild.style.transform =
    "translate(" + sx * 32 + "px," + -sy * 32 + "px)";
}
$("stick").onpointermove = joystick;
$("stick").onlostpointercapture = () => {
  stick = null;
  sx = sy = 0;
  $("stick").firstChild.style.transform = "";
};
const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v));
function update(dt) {
  const p = player,
    held = (k) => +keys.has(k),
    before = { x: p.x, z: p.z };
  if (target !== -1) {
    const n = nodes[target];
    while (path.length && dist(p, path[0]) < 0.025) path.shift();
    const d = path[0] || n,
      l = dist(d, p),
      f = Math.min((dt * 5.2) / l, 1);
    const diff = angle(Math.atan2(d.x - p.x, p.z - d.z) - p.yaw);
    p.yaw += diff * Math.min(dt * 8, 1);
    p.pitch += (0.035 - p.pitch) * Math.min(1, dt * 6);
    if (path.length) {
      p.x += (d.x - p.x) * f;
      p.z += (d.z - p.z) * f;
    } else if (Math.abs(diff) < 0.08) {
      const i = target;
      halt();
      if (dist(n, p) < 3.4 && atFront(n)) task(i);
    }
  } else {
    p.yaw += (held("ArrowRight") - held("ArrowLeft")) * dt * 2.15;
    const a = held("KeyD") - held("KeyA") + sx,
      b =
        held("KeyW") - held("KeyS") + held("ArrowUp") - held("ArrowDown") + sy;
    const v =
      ((keys.has("ShiftLeft") || keys.has("ShiftRight") ? 6.8 : 3.85) * dt) /
      Math.max(1, Math.hypot(a, b));
    const x = p.x + (Math.cos(p.yaw) * a + Math.sin(p.yaw) * b) * v,
      z = p.z + (Math.sin(p.yaw) * a - Math.cos(p.yaw) * b) * v;
    if (clear(x, p.z)) p.x = x;
    if (clear(p.x, z)) p.z = z;
  }
  const old = steps;
  steps += dist(p, before) * 3.2;
  if (Math.floor(old / pi) !== Math.floor(steps / pi)) tone(92, 0.14, 0.065);
  near = nodes.findIndex((n) => dist(n, p) < 3.4 && atFront(n));
}
const radar = $("radar").getContext("2d"),
  compass = $("compass").getContext("2d");
const ice = "#81ffe0",
  amber = "#ffb34e";
function instruments() {
  const c = radar;
  c.clearRect(0, 0, 344, 344);
  c.save();
  c.translate(172, 172);
  c.scale(9, 9);
  c.fillStyle = "#ceeaff19";
  for (let i = -16; i <= 16; i += 4) {
    c.fillRect(i, -18, 0.13, 36);
    c.fillRect(-18, i, 36, 0.13);
  }
  c.lineWidth = 0.16;
  c.strokeStyle = "#e1eeff88";
  c.strokeRect(-16, -16, 32, 32);
  for (const w of walls) {
    c.fillStyle = w.w > 4 ? "#859db599" : "#7190ad77";
    c.fillRect(w.x - w.w / 2, w.z - w.d / 2, w.w, w.d);
    if (w.w > 4) c.strokeRect(w.x - w.w / 2, w.z - w.d / 2, w.w, w.d);
  }
  c.save();
  c.translate(player.x, player.z);
  c.rotate(player.yaw);
  c.fillStyle = "#b9fffa47";
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-4.4, -7);
  c.lineTo(4.4, -7);
  c.fill();
  c.fillStyle = "white";
  c.beginPath();
  c.moveTo(0, -1.7);
  c.lineTo(1.3, 1.3);
  c.lineTo(0, 0.8);
  c.lineTo(-1.3, 1.3);
  c.fill();
  c.restore();
  if (path.length) {
    c.fillStyle = ice;
    path.forEach((v, i) => {
      if (i % 2 === 0) c.fillRect(v.x, v.z, 0.38, 0.38);
    });
  }
  nodes.forEach((n, i) => {
    c.save();
    c.translate(n.x, n.z);
    c.rotate(pi / 4);
    c.fillStyle = progress[i] == null ? amber : ice;
    c.fillRect(-0.98, -0.98, 1.96, 1.96);
    c.restore();
  });
  c.restore();
  c.fillStyle = "white";
  c.font = "bold 22px monospace";
  c.fillText("С", 165, 24);
  const a = compass;
  a.clearRect(0, 0, 720, 96);
  a.textAlign = "center";
  for (let i = 0; i < 72; i++) {
    const x = 360 + angle((i * pi) / 36 - player.yaw) * 355;
    if (x < 0 || x > 720) continue;
    a.fillStyle = i === 0 ? ice : "#fff";
    a.fillRect(x - 1, 47, 2, i % 3 === 0 ? 18 : 8);
    if (i % 9 === 0) {
      a.font = "bold 27px monospace";
      a.fillText(["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"][i / 9], x, 32);
    }
  }
  a.fillStyle = ice;
  a.beginPath();
  a.moveTo(360, 69);
  a.lineTo(369, 83);
  a.lineTo(351, 83);
  a.fill();
}
const point = new THREE.Vector3();
function hud() {
  const w = innerWidth,
    h = innerHeight;
  nodes.forEach((n, i) => {
    const d = dist(n, player),
      m = pins[i];
    point
      .set(n.x + 0.65 * Math.sin(n.a), 1.85, n.z + 0.65 * Math.cos(n.a))
      .project(world.camera);
    const x = (point.x * 0.5 + 0.5) * w,
      y = (0.5 - point.y * 0.5) * h;
    m.hidden =
      point.z > 1 ||
      point.z < 0 ||
      x < 20 ||
      x > w - 20 ||
      y < 50 ||
      y > h - 35 ||
      d < 1.6 ||
      !atFront(n);
    if (!m.hidden) {
      m.style.transform =
        "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      m.lastChild.textContent = m.matches(":hover")
        ? n.name
        : Math.round(d) + " м";
    }
  });
  const button = $("use"),
    text = target !== -1 ? "Остановиться" : near !== -1 ? nodes[near].name : "";
  button.hidden = !text;
  if (button.dataset.text !== text) {
    button.dataset.text = text;
    button.innerHTML =
      (target < 0 && innerWidth > 850 ? "<kbd>E</kbd>" : "") + text;
  }
  instruments();
}
let last = 0;
function frame(ms) {
  const dt = Math.min(0.06, (ms - last) / 1000);
  last = ms;
  if (!panel.open) update(dt);
  world.draw(player, ms / 1000, dt, steps, progress);
  hud();
  $("loading")?.remove();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
