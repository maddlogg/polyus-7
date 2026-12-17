"use strict";

const $ = (id) => document.getElementById(id);

// Задания и варианты ответов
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

// Препятствия и точки подхода к узлам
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

// Запуск сцены и сохранение прогресса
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

// Ветер и звуковые сигналы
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

// Проверка столкновений и прокладка маршрута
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

// Окна заданий, финалы и меню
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

// Клавиатура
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

// Обзор мышью, свайпы и экранный джойстик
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

// Движение игрока и следование по маршруту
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

// Радар, компас и метки узлов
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

// Игровой цикл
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

// Создание и отрисовка 3D-сцены
function makeWorld(canvas, nodes, walls) {
  const T = THREE,
    V = (...a) => new T.Vector3(...a),
    pi = Math.PI,
    tau = 2 * pi;
  let seed = 7623;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(67, 1, 0.045, 160);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
  });
  scene.fog = new T.FogExp2(0x465984, 0.019);
  camera.rotation.order = "YXZ";

  function paint(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // Ночное небо
  const skyTex = paint(6144, 1280, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [a, b] of [
      [0, "#06122e"],
      [0.46, "#102748"],
      [0.66, "#204776"],
      [0.84, "#726ca0"],
      [0.96, "#ffa78f"],
      [1, "#ffb98a"],
    ])
      g.addColorStop(a, b);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5800; i++) {
      const s = rand() ** 9 * 2 + 0.6;
      c.fillStyle = "rgba(222,255,255," + (0.22 + rand() * 0.78) + ")";
      c.fillRect(rand() * w, rand() * h, s, s);
    }
    c.globalCompositeOperation = "lighter";
    for (let j = 0; j < 3; j++) {
      for (let x = 0; x < w; x++) {
        const a = (x * tau) / w,
          q =
            Math.sin(6 * a + j * 0.86) +
            0.21 * Math.sin(13 * a + 0.7 * j) +
            0.045 * Math.sin(38 * a);
        const y = 883 + q * 115 - j * 92 + Math.sin(3 * a) * 100,
          size = 245 + Math.sin(a * 8) * 67 + rand() * 44;
        const band = c.createLinearGradient(x, y - size, x, y + 64);
        const k =
          (0.62 + 0.25 * Math.sin(a * 9) + rand() * 0.14) *
          (j === 0 ? 1 : 0.45);
        band.addColorStop(0, "rgba(9,43,86,0)");
        band.addColorStop(0.57, "rgba(6,87,82," + k * 0.53 + ")");
        band.addColorStop(0.76, "rgba(7,170,114," + k + ")");
        band.addColorStop(0.84, "rgba(13,148,118," + k * 0.8 + ")");
        band.addColorStop(1, "rgba(3,76,45,0)");
        c.fillStyle = band;
        c.fillRect(x, y - size, 1, size + 64);
      }
    }
    const x = w * 0.546,
      y = 879;
    const glow = c.createRadialGradient(x, y, 31, x, y, 181);
    glow.addColorStop(0, "#f9d1c790");
    glow.addColorStop(1, "#ffc59000");
    c.fillStyle = glow;
    c.fillRect(x - 181, y - 181, 362, 362);
    c.fillStyle = "#ffefc8";
    c.beginPath();
    c.arc(x, y, 40, 0, tau);
    c.fill();
  });
  const sky = new T.Mesh(
    new T.SphereGeometry(124, 48, 32),
    new T.ShaderMaterial({
      uniforms: { tex: { value: skyTex } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 dir;uniform sampler2D tex;
    void main(){vec3 v=normalize(dir);vec2 uv=vec2(0.5+atan(v.x,-v.z)/6.283185,clamp((asin(v.y)+0.04)/1.31,0.001,0.999));
      gl_FragColor=texture2D(tex,uv);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -5;
  scene.add(sky);

  // Статические детали сцены объединяем в один буфер с цветами граней.
  let xyz = [],
    rgb = [],
    origin = V(),
    turn = 0;
  const transform = (v) => v.applyAxisAngle(V(0, 1, 0), turn).add(origin);
  const group = (x, y, z, angle = 0) => {
    origin.set(x, y, z);
    turn = angle;
  };
  const normal = V(),
    edge = V(),
    color = new T.Color();

  function face(a, b, c, tint, flat = false) {
    normal.subVectors(b, a).cross(edge.subVectors(c, a)).normalize();
    const l = flat
      ? 1
      : 0.56 + 0.4 * normal.y + 0.19 * normal.x + 0.1 * normal.z;
    color.set(tint).multiplyScalar(Math.max(0.23, l));
    xyz.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    for (let i = 0; i < 3; i++) rgb.push(color.r, color.g, color.b);
  }

  function solid(geo, x, y, z, w, h, d, col, rotation, flat = false) {
    const points = [],
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = V().fromBufferAttribute(p, i);
      a.x *= w;
      a.y *= h;
      a.z *= d;
      if (rotation) a.applyQuaternion(rotation);
      a.x += x;
      a.y += y;
      a.z += z;
      points.push(transform(a));
    }
    const ids = geo.index?.array;
    for (let i = 0; i < (ids?.length || p.count); i += 3)
      face(
        points[ids ? ids[i] : i],
        points[ids ? ids[i + 1] : i + 1],
        points[ids ? ids[i + 2] : i + 2],
        col,
        flat,
      );
  }
  const cube = new T.BoxGeometry(),
    cone = new T.ConeGeometry(1, 1, 8),
    rock = new T.IcosahedronGeometry(1, 0);
  const box = (x, y, z, w, h, d, col, flat = false) =>
    solid(cube, x, y, z, w, h, d, col, null, flat);
  const rod = (a, b, r, col) => {
    const u = V(...a),
      v = V(...b),
      dir = v.clone().sub(u),
      mid = v.add(u).multiplyScalar(0.5);
    solid(
      cube,
      ...mid.toArray(),
      r,
      dir.length(),
      r,
      col,
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()),
    );
  };

  function bundle() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    xyz = [];
    rgb = [];
    return new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    );
  }
  const dark = 0x1b2b47,
    metal = 0x465674,
    rust = 0xd94728,
    white = 0xe6eafa,
    ice = 0x9ebce1,
    gold = 0xffaf47,
    light = 0xffe6a8;
  const halo = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    [1, 0.44, 0.17, 0.052, 0].forEach((a, i) =>
      g.addColorStop(
        [0, 0.09, 0.26, 0.56, 1][i],
        "rgba(255,255,255," + a + ")",
      ),
    );
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

  function flare(x, y, z, size, tint = 0xff8334, opacity = 0.65) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: tint,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity,
        depthWrite: false,
        fog: false,
      }),
    );
    s.position.copy(transform(V(x, y, z)));
    s.scale.setScalar(size);
    scene.add(s);
    return s;
  }

  function label(msg, x, y, z, w, h, fg, bg) {
    const tex = paint(512, 128, (c, W, H) => {
      if (bg) {
        c.fillStyle = bg;
        c.fillRect(0, 0, W, H);
      }
      c.fillStyle = fg;
      c.font = "900 102px Arial";
      c.textAlign = "center";
      c.fillText(msg, 256, 102, 480);
    });
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      }),
    );
    m.position.copy(transform(V(x, y, z)));
    m.rotation.y = turn;
    scene.add(m);
    return m;
  }

  // Неровный горный горизонт, отдельные грани снега и скал.
  for (let i = 0; i < 72; i++) {
    const a = (tau * i) / 72,
      r = 52 + rand() * 25,
      x = r * Math.sin(a),
      z = r * Math.cos(a),
      h = 7 + rand() * 13;
    group(x, -1, z, a);
    const top = V(0, h, 0),
      rims = [];
    for (let j = 0; j < 11; j++) {
      const p = (tau * j) / 11,
        rad = 12 + rand() * 9;
      rims.push(V(Math.cos(p) * rad, 0, Math.sin(p) * rad));
    }
    const caps = rims.map((p) => p.clone().lerp(top, 0.46 + rand() * 0.43));
    for (let j = 0; j < 11; j++) {
      const k = (j + 1) % 11,
        b = rims[j],
        d = rims[k],
        u = caps[j],
        v = caps[k];
      const tri = (a, b, c, t) =>
        face(...[a, b, c].map((p) => transform(p.clone())), t);
      tri(top, v, u, white);
      tri(u, v, b, 0x354570);
      tri(v, d, b, 0x273a63);
    }
  }
  const mountains = bundle();
  mountains.material.fog = false;
  mountains.material.color.setHex(0x9ba6da);
  scene.add(mountains);
  group(0, 0, 0);

  function pine(x, z, h) {
    box(x, h * 0.24, z, 0.24, h * 0.5, 0.24, dark);
    for (let j = 0; j < 4; j++) {
      const y = h * (0.34 + 0.174 * j),
        r = h * (0.258 - j * 0.042);
      solid(cone, x, y, z, r, h * 0.43, r, 0x112947);
      solid(cone, x, y + h * 0.06, z, r * 0.84, h * 0.36, r * 0.84, 0x779aca);
    }
  }
  for (let i = 0; i < 410; i++) {
    const a = rand() * tau,
      r =
        (18 + rand() * 20) /
        Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    pine(Math.cos(a) * r, Math.sin(a) * r, 2 + rand() * 10);
  }
  for (let i = 0; i < 180; i++) {
    const side = rand() < 0.5 ? 1 : -1,
      q = (rand() - 0.5) * 36,
      r = side * (16.9 + rand() * 1.7);
    solid(
      rock,
      ...(i % 2 ? [q, 0, r] : [r, 0, q]),
      1 + rand() * 3,
      0.45 + rand() * 1.27,
      1 + rand() * 2,
      ice,
    );
  }

  // Освещение, снег на земле и провода
  const lamps = [
    [-5.7, 4.6, 1],
    [5.85, 4, -1],
    [-4.7, -6, 1],
    [5, -6, -1],
    [-5, 13, 1],
    [5, 13, -1],
  ];
  const ground = paint(2048, 2048, (c, w, h) => {
    c.fillStyle = "#849cc5";
    c.fillRect(0, 0, w, h);
    c.translate(1024, 1024);
    c.scale(48, 48);

    function spot(x, z, r, color) {
      const g = c.createRadialGradient(x, z, 0, x, z, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(96,123,185,0)");
      c.fillStyle = g;
      c.fillRect(x - r, z - r, r * 2, r * 2);
    }
    for (let i = 0; i < 420; i++)
      spot(
        rand() * 40 - 20,
        rand() * 40 - 20,
        rand() * 3 + 0.4,
        rand() < 0.55 ? "#455b932c" : "#d0e2ff4f",
      );
    for (let i = 0; i < 2; i++) {
      c.save();
      c.rotate((i * pi) / 2);
      c.fillStyle = "#31467438";
      c.fillRect(-2, -16, 4, 32);
      for (const x of [-1.12, 1.12]) {
        c.fillStyle = "#2c41684a";
        c.fillRect(x - 0.22, -16, 0.44, 32);
        for (let z = -16; z < 16; z += 0.18) {
          c.fillStyle = "#1f346035";
          c.fillRect(x - 0.21, z, 0.42, 0.089);
          c.fillStyle = "#cbe9ff40";
          c.fillRect(x - 0.26, z, 0.056, 0.17);
        }
      }
      c.restore();
    }
    for (const [x, z, r] of lamps) {
      spot(x, z, 1.3, "#101937dd");
      spot(x + r * 1.52, z, 3.8, "#ffb269");
      spot(x + r * 1.5, z, 1.8, "#fff2bb");
    }
    for (const n of nodes) {
      c.save();
      c.translate(n.x, n.z);
      c.rotate(-n.a);
      c.fillStyle = "#172856a6";
      c.fillRect(-5.3, -6, 10.6, 6.3);
      for (let i = -4; i <= 4; i += 2) spot(i, 0, 2.4, "#182345dc");
      spot(0, 0.1, 3, "#f39148");
      spot(-2, 0.1, 2.1, "#ffb152");
      spot(2.6, 0.1, 2.1, "#ffad42");
      c.restore();
    }
    for (const b of walls) if (b.w < 3) spot(b.x, b.z, 1.55, "#1b2c5ad1");
    for (let i = 0; i < 86000; i++) {
      c.fillStyle = rand() < 0.5 ? "#182e551a" : "#e6f4ff33";
      c.fillRect(
        rand() * 42 - 21,
        rand() * 42 - 21,
        0.03 + rand() * 0.15,
        0.025 + rand() * 0.054,
      );
    }
  });
  ground.anisotropy = 4;
  const plane = new T.Mesh(
    new T.PlaneGeometry(2048 / 48, 2048 / 48),
    new T.MeshBasicMaterial({ map: ground }),
  );
  plane.rotation.x = -pi / 2;
  scene.add(plane);
  box(0, -0.17, 0, 128, 0.3, 128, ice);
  const blink = [],
    monitors = [];
  for (const [x, z, r] of lamps) {
    box(x, 2.55, z, 0.15, 5.1, 0.15, dark);
    box(x, 0.44, z, 0.32, 0.88, 0.32, metal);
    for (const y of [0.48, 0.75, 1.38]) box(x, y, z, 0.33, 0.13, 0.33, gold);
    rod([x, 4.05, z], [x + r, 5, z], 0.085, metal);
    box(x + r * 0.71, 5, z, 1.7, 0.11, 0.14, dark);
    box(x + r * 1.45, 4.92, z, 0.74, 0.18, 0.45, dark);
    box(x + r * 1.45, 4.79, z, 0.68, 0.08, 0.42, light, true);
    flare(x + r * 1.45, 4.68, z, 3.1, 0xff963f, 0.9);
  }

  function wire(x1, y1, z1, x2, y2, z2, sag) {
    const p = (t) => [
      x1 + (x2 - x1) * t,
      y1 + (y2 - y1) * t - sag * 4 * t * (1 - t),
      z1 + (z2 - z1) * t,
    ];
    for (let i = 0; i < 16; i++)
      rod(p(i / 16), p((i + 1) / 16), 0.037, 0x11182a);
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i <= 2; i += 2) {
      const [x, z] = lamps[i + j],
        [u, v] = lamps[i + j + 2];
      wire(x, 5, z, u, 5, v, 1.33);
    }
  for (const [x, z] of lamps.slice(0, 2))
    wire(x, 5, z, Math.sign(x) * 11, 4.5, -1, 1);

  // Мачта с раскосами и переменным сечением.
  function mast(x, z, height) {
    const pos = (h, j) => [
      x + Math.cos((j * tau) / 3) * (height - h + 4) * 0.078,
      h,
      z + Math.sin((j * tau) / 3) * (height - h + 4) * 0.078,
    ];
    for (let i = 0; i < 9; i++) {
      const l = (i * height) / 9,
        h = l + height / 9,
        col = i % 2 ? white : rust;
      for (let j = 0; j < 3; j++) {
        rod(pos(l, j), pos(h, j), 0.16, col);
        rod(pos(h, j), pos(h, j + 1), 0.115, col);
        rod(pos(l, j), pos(h, j + 1), 0.076, col);
        rod(pos(h, j), pos(l, j + 1), 0.065, col);
      }
      if (i % 3 === 2) {
        box(x, h, z, 1.5, 0.13, 1.5, dark);
        box(x, h + 0.23, z, 0.24, 0.31, 0.24, 0xff3820, true);
        blink.push(flare(x, h + 0.28, z, 3.8, 0xff2914, 1));
      }
    }
    box(x, height + 1, z, 0.1, 2, 0.1, white);
    box(x, height + 2, z, 0.2, 0.3, 0.2, 0xff3820, true);
    blink.push(flare(x, height + 2, z, 4.2, 0xff3411, 1));
    for (const i of [-1, 1])
      wire(x, height * 0.71, z, x + i * 9, 0, z - 2, 0.2);
  }
  mast(-6.25, -14.5, 15);
  mast(14, 14, 10);

  function dish(x, y, z, size) {
    box(x, y + 0.9, z, 0.45, 1.8, 0.45, metal);
    const rotation = new T.Quaternion().setFromUnitVectors(
      V(0, 1, 0),
      V(-0.64, 0.66, 0.42).normalize(),
    );
    const p = (a, r) =>
      V(Math.sin(a) * r, r * r * 0.36, Math.cos(a) * r)
        .multiplyScalar(size)
        .applyQuaternion(rotation)
        .add(V(x, y + 1.6, z));
    const tip = V(0, 1.09 * size, 0)
      .applyQuaternion(rotation)
      .add(V(x, y + 1.6, z));
    for (let j = 0; j < 24; j++) {
      const a = (j * tau) / 24,
        b = ((j + 1) * tau) / 24;
      for (let k = 0; k < 4; k++) {
        const [u, v, s, t] = [
          p(a, k / 4),
          p(b, k / 4),
          p(a, (k + 1) / 4),
          p(b, (k + 1) / 4),
        ].map(transform);
        face(u, s, t, j % 2 ? white : ice);
        face(u, t, v, j % 2 ? white : ice);
      }
      rod(p(a, 1).toArray(), p(b, 1).toArray(), 0.067, white);
      if (j % 6 === 0) rod(p(a, 0.93).toArray(), tip.toArray(), 0.055, dark);
    }
    box(...tip.toArray(), 0.34, 0.32, 0.34, rust);
  }
  dish(9, 4, -2, 3.15);
  dish(3, 4, -11, 1.7);

  // Здания и оборудование станции
  for (const [i, n] of nodes.entries()) {
    group(n.x, 0, n.z, n.a);
    const coat = [0xb63b28, 0xca442d, 0x366481, 0xc38932][i];
    box(0, 1.94, -3, 10, 3.88, 6, coat);
    box(0, 0.43, -3, 10.14, 0.86, 6.12, dark);
    for (let j = -4.95; j < 5; j += 0.26)
      box(j, 2.15, -3, 0.075, 3.36, 6.13, coat);
    for (let j = -5.95; j < 0; j += 0.28) box(0, 2, j, 10.1, 3.67, 0.092, coat);
    for (let x of [-4.94, 4.94, -1.05, 1.05])
      box(x, 2, 0.055, 0.17, 3.8, 0.26, dark);
    box(0, 3, -3, 10.16, 0.22, 6.15, white);
    box(0, 3.84, -3, 10.55, 0.29, 6.55, dark);
    box(0, 4.035, -3, 10.58, 0.16, 6.6, white);
    for (let j = 0; j < 38; j++)
      solid(
        cone,
        rand() * 10 - 5,
        3.81,
        0.28,
        0.05,
        0.22 + rand() * 0.7,
        0.05,
        ice,
        new T.Quaternion().setFromAxisAngle(V(1, 0, 0), pi),
      );
    for (const x of [-3, 3]) {
      box(x, 1.98, 0.16, 2.99, 1.49, 0.18, dark);
      box(x, 1.98, 0.262, 2.73, 1.25, 0.04, 0xff9337, true);
      for (let j = 0; j < 4; j++) {
        box(
          x - 1.02 + j * 0.68,
          2.03,
          0.29,
          0.62,
          1.13,
          0.027,
          rand() < 0.55 ? light : gold,
          true,
        );
        if (j % 2)
          box(x - 1.02 + j * 0.68, 1.58, 0.32, 0.5, 0.26, 0.03, 0xad4f28);
      }
      box(x, 2.21, 0.34, 2.84, 0.069, 0.08, dark);
      box(x, 1.23, 0.29, 3.15, 0.12, 0.43, white);
      flare(x, 1.97, 0.55, 4, 0xff862a, 0.48);
    }
    box(0, 1.44, 0.15, 1.87, 2.92, 0.17, dark);
    box(0, 1.4, 0.27, 1.52, 2.76, 0.14, metal);
    box(0, 1.43, 0.38, 1.18, 1.24, 0.16, dark);
    const screen = label(
      "> _",
      0,
      1.54,
      0.47,
      1.01,
      0.71,
      "#1d273c",
      "#ffb544",
    );
    monitors.push(screen);
    for (let k = 0; k < 7; k++)
      box(
        -0.4 + k * 0.13,
        0.986,
        0.49,
        0.088,
        0.061,
        0.05,
        k === 0 ? gold : ice,
      );
    box(0, 2.91, 0.37, 2.2, 0.11, 0.82, dark);
    box(0, 2.82, 0.53, 1.58, 0.065, 0.17, light, true);
    flare(0, 2.74, 0.59, 2);
    label(n.name.toUpperCase(), 0, 3.38, 0.2, 3.82, 0.65, "#fbedd9", "#162335");
    label("0" + (i + 1), -4.1, 3.39, 0.2, 1.28, 0.6, "#ffffff");
    box(-3.8, 4.67, -3, 0.58, 1.4, 0.64, metal);
    box(-3.8, 5.4, -3, 0.8, 0.1, 0.84, dark);
    for (let j = 0; j < 3; j++)
      box(-2.2 + j * 0.54, 4.44, -4, 0.068, 0.95 + j * 0.65, 0.06, ice);
    for (let x of [-4.5, 4.5])
      solid(rock, x, 0.06, 0.37, 1.65, 0.56, 0.78, white);
  }
  group(0, 0, 0);
  for (const { x, z, type } of walls)
    if (type === "crate") {
      box(x, 0.66, z, 1.7, 1.32, 1.55, 0x995032);
      box(x, 1.37, z, 1.78, 0.13, 1.64, white);
      for (const dx of [-0.65, 0.65])
        box(x + dx, 0.68, z, 0.093, 1.36, 1.58, dark);
      for (const y of [0.12, 1.15]) box(x, y, z, 1.72, 0.14, 1.58, metal);
    }
  for (let k = 0; k < 4; k++) {
    group(0, 0, 0, (k * pi) / 2);
    for (let i = -16; i <= 16; i += 2) {
      box(i, 0.68, 16, 0.14, 1.36, 0.14, dark);
      box(i, 1.18, 16, 0.18, 0.19, 0.18, gold);
    }
    for (let y of [0.5, 1.02]) box(0, y, 16, 32, 0.08, 0.08, metal);
  }
  scene.add(bundle());

  // Метель
  const snow = new T.BufferGeometry(),
    flakes = new Float32Array(2200 * 3);
  for (let i = 0; i < flakes.length; i++) flakes[i] = rand() * 40 - 20;
  snow.setAttribute("position", new T.BufferAttribute(flakes, 3));
  const storm = new T.Points(
    snow,
    new T.PointsMaterial({
      color: 0xe9f9ff,
      size: 0.043,
      transparent: true,
      opacity: 0.77,
      depthWrite: false,
    }),
  );
  scene.add(storm);

  // Рация отрисовывается поверх мира отдельной камерой.
  group(0, 0, 0);
  const handScene = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  lens.position.z = 15;
  box(0, 0, 0, 1.89, 3.54, 0.82, 0x141d2e);
  box(0, 0, 0.42, 1.7, 3.46, 0.17, 0x334059);
  for (const x of [-0.9, 0.9]) {
    box(x, 0.02, 0.4, 0.14, 3.45, 0.31, 0x1d2c40);
    for (let i = 0; i < 5; i++)
      box(x, -0.1 - i * 0.22, 0.46, 0.18, 0.11, 0.26, 0x4e5e72);
  }
  box(-0.66, 1.96, 0, 0.36, 0.46, 0.38, dark);
  box(-0.66, 2.38, 0, 0.21, 0.56, 0.23, metal);
  box(-0.66, 3.57, 0, 0.115, 2.28, 0.14, 0x152036);
  box(-0.66, 4.7, 0, 0.15, 0.13, 0.16, dark);
  box(-0.66, 2.64, 0, 0.2, 0.08, 0.2, gold);
  for (let x of [0.05, 0.58]) {
    box(x, 1.98, 0, 0.42, 0.45, 0.48, 0x11192a);
    box(x, 2.2, 0, 0.4, 0.04, 0.47, 0x5d6e84);
    for (let j = -1; j < 2; j++)
      box(x + j * 0.114, 1.98, 0.25, 0.04, 0.33, 0.04, metal);
  }
  box(-0.99, 0.85, 0.1, 0.18, 0.63, 0.36, rust);
  box(0, 0.84, 0.55, 1.51, 0.94, 0.13, 0x0c1527);
  for (let i = 0; i < 6; i++)
    box(0, 0.1 - i * 0.15, 0.54, 1.23, 0.085, 0.055, 0x0c1424);
  box(-0.52, 1.51, 0.53, 0.27, 0.084, 0.05, 0x63ffe1, true);
  box(0.52, 1.51, 0.53, 0.25, 0.084, 0.05, gold, true);
  const hand = bundle();
  handScene.add(hand);
  const dial = paint(152, 74, (c) => {
    c.fillStyle = "#78ebce";
    c.fillRect(0, 0, 152, 74);
    c.fillStyle = "#122f38";
    c.font = "bold 14px monospace";
    c.fillText("CH 07", 8, 18);
    c.font = "bold 34px monospace";
    c.fillText("145.80", 8, 58);
    for (let i = 0; i < 5; i++)
      c.fillRect(102 + i * 8, 18 - i * 3, 5, i * 3 + 3);
  });
  const lcd = new T.Mesh(
    new T.PlaneGeometry(1.34, 0.73),
    new T.MeshBasicMaterial({ map: dial }),
  );
  lcd.position.set(0, 0.84, 0.62);
  hand.add(lcd);

  // Настройка камер и отрисовка кадра
  function resize() {
    const a = innerWidth / innerHeight;
    camera.aspect = a;
    camera.fov = a < 1 ? 79 : 67;
    camera.updateProjectionMatrix();
    const scale = Math.min(0.92, 810 / innerHeight, 1480 / innerWidth);
    renderer.setSize(
      Math.round(innerWidth * scale),
      Math.round(innerHeight * scale),
      false,
    );
    lens.left = -6 * a;
    lens.right = 6 * a;
    lens.top = 6;
    lens.bottom = -6;
    lens.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);
  renderer.autoClear = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function draw(player, t, dt, walk, progress) {
    const sway = reduce ? 0 : Math.sin(walk);
    camera.position.set(player.x, 1.77 + sway * 0.028, player.z);
    camera.rotation.set(player.pitch, -player.yaw, 0, "YXZ");
    sky.position.copy(camera.position);
    camera.updateMatrixWorld();
    blink.forEach(
      (s) => (s.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3))),
    );
    for (let j = 0; j < flakes.length; j += 3) {
      flakes[j] += dt * 0.57;
      flakes[j + 1] -= dt * (1.12 + (j % 7) * 0.09);
      if (flakes[j] > 20) flakes[j] -= 40;
      if (flakes[j + 1] < -0.1) flakes[j + 1] += 13;
    }
    snow.attributes.position.needsUpdate = true;
    monitors.forEach((s, i) =>
      s.material.color.setHex(progress[i] == null ? 0xffffff : 0x56ffff),
    );
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    const small = camera.aspect < 1;
    hand.scale.setScalar(small ? 0.66 : 1);
    hand.position.set(
      lens.right - (small ? 0.94 : 2.05) + sway * 0.051,
      -5.95 + sway * 0.063 + (reduce ? 0 : Math.sin(t * 1.7) * 0.026),
      0,
    );
    hand.rotation.set(-0.22, -0.32, 0.19);
    renderer.render(handScene, lens);
  }
  return { draw, camera };
}
