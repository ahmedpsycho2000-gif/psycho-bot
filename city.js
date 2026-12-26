// The living castle (the user, 2026-12-24: «اعمل صفحة الموبايل بنفس الشكل»): the city's picture with a name on each
// building, the companion who walks the bot's last visit, the castle's page by building, all the castles as tiles.
// What it shows comes in «lv» of each castle (remote/page_castle.py); it starts nothing itself: every button goes through
// run() of app.js, the same commands as everywhere. Loaded before app.js; uses its helpers (el, run, row, val, D, cur ...).
"use strict";

// building -> [name, x, y, its name's distance under it, routines, daily tasks]: reports/city_view.py PLACES (checked by
// tests/test_page_castle.py)
const PLACES = {
  "palace": ["القصر الملكي", 441, 309, 95, ["phone", "daily"], [0, 1, 4, 3, 24, 6, 17]],
  "mines": ["المزارع والمناجم", 129, 889, 60, ["gather"], [19, 25]],
  "camps": ["معسكرات الجنود", 767, 828, 100, [], [12]],
  "tents": ["خيم العلاج", 497, 1130, 40, [], [9]],
  "war_hall": ["قاعة الحرب", 818, 351, 65, ["raid"], [18]],
  "heroes": ["منصة الأبطال", 523, 652, 85, ["knight"], [10, 27]],
  "skirmish": ["مناوشة الصحراء", 1021, 686, 60, ["camp"], [5, 23]],
  "watchtower": ["برج المراقبة", 1349, 209, 70, ["shield"], []],
  "alliance": ["مقر الحلف", 228, 441, 75, [], [22, 16, 8]],
  "wishes": ["دار الأمنيات", 375, 554, 75, [], [13]],
  "camel": ["متجر الجمل", 1236, 526, 50, [], [15]],
  "market": ["السوق", 1350, 592, 55, [], [11]],
  "traps": ["ورشة الأفخاخ", 1098, 592, 55, [], [7, 26]],
  "ship": ["سفينة البضائع", 1498, 327, 85, ["dice"], [14]],
  "events": ["مركز الأحداث", 70, 385, 80, [], [21, 2, 20]]
};
const GOLD_TASKS = { 14: "بيصرف دهب", 15: "فيه حاجات بالدهب" };
const CITY_W = 1789, CITY_H = 1221;

const ICONS = { castle: "M4 21V8h3v2h2V8h2v2h2V8h2v2h2V8h3v13zM10 21v-4a2 2 0 0 1 4 0v4", cal: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  set: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5", chart: "M4 20V4M4 20h16M8 15l4-5 3 3 5-7",
  log: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", play: "M7 4l13 8-13 8z", pause: "M8 5v14M16 5v14",
  moon: "M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z", chev: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7", stop: "M6 6h12v12H6z",
  warn: "M12 3l10 18H2zM12 10v5M12 18h.01", door: "M14 4h6v16h-6M4 12h11M11 8l4 4-4 4", home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7", grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", turn: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5",
  swords: "M4 4l12 12M20 4L8 16M14 18l4-4M6 14l4 4M17 17l3 3M7 17l-3 3", cup: "M7 4h10v5a5 5 0 0 1-10 0zM7 5H4c0 4 1 5 3 5M17 5h3c0 4-1 5-3 5M12 14v4M8 21h8M9 18h6",
  close: "M6 6l12 12M18 6L6 18", crown: "M4 8l4 4 4-7 4 7 4-4-2 10H6zM6 21h12" };
const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
function ic(name) {
  const s = svg("svg", { viewBox: "0 0 24 24", class: "i", "aria-hidden": "true" });
  s.append(svg("path", { d: ICONS[name] || ICONS.castle }));
  return s;
}

const FRIENDS = {
  cam: ["سمسم", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><ellipse cx="50" cy="98" rx="33" ry="5" fill="#000000" fill-opacity="0.2"/><g class="bd"><g class="lg"><path d="M32 66h9v29q0 3-4 3h-5Z" fill="#b97b3f"/></g><g class="lg o"><path d="M61 66h9v29q0 3-4 3h-5Z" fill="#b97b3f"/></g><g class="lg o"><path d="M25 66h9v29q0 3-4 3h-5Z" fill="#d99a55"/></g><g class="lg"><path d="M54 66h9v29q0 3-4 3h-5Z" fill="#d99a55"/></g><path d="M18 62Q15 45 31 42Q35 22 47 24Q58 26 61 42Q70 44 72 40V24h15v22Q86 73 64 74H32Q20 74 18 62Z" fill="#e2a660"/><path d="M18 60Q13 66 15 73" stroke="#b97b3f" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M29 45Q34 21 47 23Q60 25 64 45L61 60Q46 65 31 60Z" fill="#1f7a78"/><path d="M31 53Q46 58 63 53L61 60Q46 65 31 60Z" fill="#ffd26b"/><circle cx="36" cy="66" r="2.6" fill="#c22f1f"/><circle cx="47" cy="67" r="2.6" fill="#c22f1f"/><circle cx="57" cy="66" r="2.6" fill="#c22f1f"/><path d="M68 8Q68 1 74 3L78 9Z" fill="#b97b3f"/><path d="M69 18Q69 5 82 5Q90 5 92 14Q101 16 99 26Q96 33 86 31Q70 33 69 18Z" fill="#e2a660"/><path d="M90 19q9 1 9 7q-3 6-11 5q-4-8 2-12Z" fill="#f3cda0"/><circle cx="82" cy="15" r="5.6" fill="#fff"/><circle cx="83.5" cy="15.5" r="3.4" fill="#3a1f12"/><circle cx="84.8" cy="14" r="1.1" fill="#fff"/><path d="M89 27q4 2 7-1" stroke="#8a4f26" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M71 36q8 5 17 0v7q-9 5-17 0Z" fill="#c22f1f"/></g></svg>`],
  grd: ["زيدان", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><ellipse cx="50" cy="98" rx="26" ry="5" fill="#000000" fill-opacity="0.2"/><g class="bd"><path d="M80 14V97" stroke="#7b4b2b" stroke-width="3.5" stroke-linecap="round"/><path d="M80 0l6 13-6 5-6-5Z" fill="#dfe6ea"/><g class="lg"><path d="M36 76h12v19h-13Z" fill="#6b3a26"/></g><g class="lg o"><path d="M52 76h12v19h-11Z" fill="#6b3a26"/></g><path d="M31 54Q50 45 69 54L72 81Q50 88 28 81Z" fill="#1f7a78"/><path d="M29 71Q50 77 71 71v6Q50 83 29 77Z" fill="#ffd26b"/><path d="M66 56Q80 58 80 66" stroke="#1f7a78" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="80" cy="67" r="5" fill="#d79a6b"/><path d="M34 57Q24 62 27 72" stroke="#1f7a78" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="28" cy="74" r="5" fill="#d79a6b"/><rect x="28" y="20" width="44" height="36" rx="17" fill="#e0a878"/><path d="M24 27Q24 4 50 4T76 27Q50 17 24 27Z" fill="#fff6e4"/><path d="M24 27Q50 15 76 27l-2 6Q50 22 26 33Z" fill="#c22f1f"/><circle cx="50" cy="13" r="4" fill="#ffd26b"/><circle cx="41" cy="38" r="5.6" fill="#fff"/><circle cx="60" cy="38" r="5.6" fill="#fff"/><circle cx="42" cy="38.6" r="3.4" fill="#3a1f12"/><circle cx="61" cy="38.6" r="3.4" fill="#3a1f12"/><path d="M42 47q8 7 17 0-8-3-17 0Z" fill="#4b2417"/></g></svg>`],
};
function friendPic(kind) {                                // our own drawing above, never anything the bot sent
  return document.importNode(new DOMParser().parseFromString((FRIENDS[kind] || FRIENDS.cam)[1], "image/svg+xml").documentElement, true);
}
function friendName() { return UI.friendName || (FRIENDS[UI.friend] || FRIENDS.cam)[0]; }

const living = (c) => (c && c.lv) || {};
const hm = (at) => { const t = new Date(at * 1000); return `${t.getHours() % 12 || 12}:${String(t.getMinutes()).padStart(2, "0")}`; };
function agoWords(at) {
  const m = Math.floor((Date.now() / 1000 - at) / 60);
  return m < 2 ? "دلوقتي" : m < 60 ? `من ${m} د` : m < 2880 ? `من ${Math.floor(m / 60)} س` : `من ${Math.floor(m / 1440)} يوم`;
}
// a danger or a missing shield is red, a task that stopped is amber
function needs(c) { return c.dg ? "bad" : (living(c).al || {}).kind || ""; }

// a small piece of the city around a building
function crop(key, w, h, k) {
  const p = PLACES[key] || PLACES.palace;
  const at = (v, half, size) => -Math.min(size * k - 2 * half, Math.max(0, v * k - half));
  return `background-size:${CITY_W * k}px ${CITY_H * k}px;background-position:${at(p[1], w / 2, CITY_W)}px ${at(p[2], h / 2, CITY_H)}px`;
}
function face(key, size) { return el("span", { class: "ph", style: `width:${size}px;height:${size}px;${crop(key, size, size, .42)}` }); }

// ---------------------------------------------------------------- the city
const SC = { n: 0, box: null, cam: null, pal: null, say: null, pins: null, hud: null, z: .62, x: 700, y: 480, step: -1, play: false, sel: "",
             timer: 0, px: 0, py: 0 };

function scene(c) {
  const fresh = SC.n !== c.n || !SC.box;
  if (!SC.box) buildScene();
  SC.n = c.n;
  const steps = living(c).s || [];
  if (fresh) { stopWalk(); SC.sel = ""; }
  if (!SC.play && (fresh || SC.count !== steps.length + ":" + (steps.length ? steps[steps.length - 1][1] : 0))) {
    SC.step = steps.length - 1;
    const last = steps[SC.step];
    stand(last ? last[0] : "palace", 0);
    speak(last ? last[2] : "", last && last[3]);
  }
  SC.count = steps.length + ":" + (steps.length ? steps[steps.length - 1][1] : 0);
  SC.pal.replaceChildren(friendPic(UI.friend), SC.say);
  drawPins();
  drawHud();
  requestAnimationFrame(() => put(0));
  return SC.box;
}

function buildScene() {
  SC.pins = el("div", {});
  SC.say = el("div", { class: "say" });
  SC.pal = el("div", { class: "pal" });
  SC.cam = el("div", { class: "cam" }, el("div", { class: "city" }),
    Object.values(PLACES).map((p) => el("i", { class: "lamp", style: `left:${p[1]}px;top:${p[2]}px` })), SC.pins, SC.pal);
  SC.hud = el("div", { class: "hud top" });
  SC.foot = el("div", { class: "hud foot" });
  SC.box = el("div", { class: "scene", id: "scene" }, SC.cam, SC.hud, SC.foot);
  hold(SC.box);
  addEventListener("resize", () => { if (SC.box.isConnected) put(0); });
}

function put(secs) {
  const w = SC.box.clientWidth, h = SC.box.clientHeight;
  if (!w || !h) return;
  SC.z = Math.max(w / CITY_W, h / CITY_H, Math.min(1.7, SC.z));
  const z = SC.z;
  SC.x = Math.max(w / 2 / z, Math.min(CITY_W - w / 2 / z, SC.x));
  SC.y = Math.max(h / 2 / z, Math.min(CITY_H + (70 - h / 2) / z, SC.y));
  SC.cam.classList.toggle("moving", !!secs);
  SC.cam.style.setProperty("--ct", `${secs || 0}s`);
  SC.cam.style.setProperty("--k", Math.max(.8, 1 / z).toFixed(3));
  SC.cam.style.transform = `translate(${w / 2 - SC.x * z}px,${h / 2 - SC.y * z}px) scale(${z})`;
  const on = w / 2 + (SC.px - SC.x) * z, half = SC.say.offsetWidth / 2 + 10;            // the words stay inside the screen
  SC.say.style.setProperty("--dx", `${Math.round(on < 0 || on > w ? 0 : on < half ? half - on : on > w - half ? w - half - on : 0)}px`);
}

// the companion walks to a building; secs 0 = is there at once
function stand(key, secs) {
  const p = PLACES[key] || PLACES.palace, x = p[1] + 14, y = p[2] + p[3] - 14;
  SC.pal.style.setProperty("--t", `${secs}s`);
  SC.pal.classList.toggle("go", secs > 0);
  SC.pal.classList.toggle("left", x < SC.px);
  SC.px = x; SC.py = y;
  SC.pal.style.left = `${x}px`; SC.pal.style.top = `${y}px`;
  SC.x = p[1]; SC.y = y - 95;
  put(secs);
}
function speak(text, bad) {
  SC.say.replaceChildren(el("b", { text: friendName() }), text);
  SC.say.hidden = !text;
  SC.say.classList.toggle("bad", !!bad);
}
function stopWalk() { clearTimeout(SC.timer); SC.play = false; if (SC.pal) SC.pal.classList.remove("go"); }

function walk(i) {
  const steps = living(cur).s || [], s = steps[i];
  if (!s) return;
  clearTimeout(SC.timer);
  const p = PLACES[s[0]] || PLACES.palace;
  const secs = UI.motion === "off" ? 0 : Math.min(2.6, Math.hypot(p[1] - SC.px, p[2] - SC.py) / 330);
  SC.step = i;
  SC.sel = s[0];
  speak(secs > .3 ? `رايح ${p[0]}` : "", false);
  stand(s[0], secs);
  drawPins(); drawHud(); markStep();
  SC.timer = setTimeout(() => {
    SC.pal.classList.remove("go");
    speak(s[2], s[3]);
    put(0);
    if (!SC.play) return;
    SC.timer = setTimeout(() => {
      if (SC.play && page === "castle" && i + 1 < steps.length) walk(i + 1);
      else { SC.play = false; drawHud(); }
    }, 2200);
  }, secs * 1000);
}
function playVisit() {
  buzz();
  if (SC.play) { stopWalk(); drawHud(); return; }
  if (!(living(cur).s || []).length) return;
  window.scrollTo({ top: 0, behavior: "smooth" });
  SC.play = true;
  walk(0);
}
function markStep() { for (const r of app.querySelectorAll("[data-step]")) r.classList.toggle("on", +r.dataset.step === SC.step); }

function drawPins() {
  const pl = living(cur).pl || {}, steps = living(cur).s || [], stopped = needs(cur) && steps.length && steps[steps.length - 1][3] ? steps[steps.length - 1][0] : "";
  const red = cur.dg || (living(cur).al || {}).do === "shield" ? "watchtower" : stopped;
  SC.pins.replaceChildren(...Object.entries(PLACES).map(([k, p]) =>
    el("button", { class: "pin" + (k === SC.sel ? " on" : k === red ? " bad" : ""), style: `left:${p[1]}px;top:${p[2] + p[3]}px`, "data-b": k },
      el("b", { text: p[0] }), pl[k] ? el("em", { text: pl[k] }) : null)));
}

function drawHud() {
  const steps = living(cur).s || [];
  SC.hud.replaceChildren(el("button", { class: "pill", onclick: leaveCastle }, ic("right"), "كل القلاع"), el("span", { class: "sp" }),
    el("button", { class: "pill round", "aria-label": "نهار أو ليل", onclick: flipLook }, ic(isNight() ? "sun" : "moon")));
  SC.foot.replaceChildren(...(steps.length ? [
    el("button", { class: "pill gold", onclick: playVisit }, ic(SC.play ? "pause" : "play"), SC.play ? "وقّف الإعادة" : `إعادة جولة ${hm(steps[0][1])}`),
    el("div", { class: "steps" }, steps.map((s, i) => el("button", { class: i > SC.step ? "" : s[3] ? "bad" : "on", "aria-label": s[2],
      onclick: () => { stopWalk(); walk(i); } })))] : []));
}

function leaveCastle() {
  const out = () => { stopWalk(); goBack(); };
  if (!Object.keys(edits).length) return out();
  confirmAsk("فيه تعديلات ما اتحفظتش. تسيبها؟").then((ok) => { if (ok) out(); });
}

// a finger on the city: drag, two fingers to zoom, a tap on a name opens the building; the companion can be carried
function hold(box) {
  const on = new Map();
  let d = null;
  box.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".hud")) return;
    on.set(e.pointerId, [e.clientX, e.clientY]);
    const pal = !!e.target.closest(".pal"), pin = e.target.closest(".pin");
    d = { x: e.clientX, y: e.clientY, cx: SC.x, cy: SC.y, pal, pin: pin && pin.dataset.b, moved: false };
    if (SC.play) { stopWalk(); drawHud(); }
  });
  addEventListener("pointermove", (e) => {
    if (!d || !on.has(e.pointerId)) return;
    const was = on.get(e.pointerId);
    on.set(e.pointerId, [e.clientX, e.clientY]);
    if (on.size === 2) {
      const o = [...on.entries()].find(([id]) => id !== e.pointerId)[1];
      SC.z *= Math.hypot(e.clientX - o[0], e.clientY - o[1]) / (Math.hypot(was[0] - o[0], was[1] - o[1]) || 1);
      d.moved = true;
      d.x = e.clientX; d.y = e.clientY; d.cx = SC.x; d.cy = SC.y;
      return put(0);
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 7) return;
    if (d.pal) {
      if (!d.moved) { SC.pal.classList.add("up"); speak("براحة عليا!", false); }
      const r = box.getBoundingClientRect();
      SC.pal.style.setProperty("--t", "0s");
      SC.px = Math.max(40, Math.min(CITY_W - 40, SC.x + (e.clientX - r.left - r.width / 2) / SC.z));
      SC.py = Math.max(100, Math.min(CITY_H - 10, SC.y + (e.clientY - r.top - r.height / 2) / SC.z + 45));
      SC.pal.style.left = `${SC.px}px`; SC.pal.style.top = `${SC.py}px`;
    } else { SC.x = d.cx - dx / SC.z; SC.y = d.cy - dy / SC.z; }
    d.moved = true;
    put(0);
  });
  const end = (e) => {
    if (!on.delete(e.pointerId) || !d || on.size) return;
    const was = d;
    d = null;
    if (was.pal) {
      SC.pal.classList.remove("up");
      const s = (living(cur).s || [])[SC.step];
      if (was.moved) { speak("ماشي، راجع مكاني", false); SC.timer = setTimeout(() => { if (page === "castle") { stand(s ? s[0] : "palace", 1); speak(s ? s[2] : "", s && s[3]); put(0); SC.pal.classList.remove("go"); } }, 1800); }
      else speak(s ? s[2] : "أيوه يا كبير؟", s && s[3]);
      put(0);
    } else if (!was.moved && was.pin && e.type === "pointerup") openPlace(was.pin);
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  box.addEventListener("wheel", (e) => { e.preventDefault(); SC.z *= e.deltaY < 0 ? 1.12 : .89; put(0); }, { passive: false });
}

// ---------------------------------------------------------------- a castle's page
const CTABS = [["home", "castle", "القلعة"], ["set", "set", "الإعدادات"], ["ev", "cal", "الأحداث"], ["stats", "chart", "الأرقام"], ["log", "log", "حصل إيه"]];

function castle() {
  const c = cur, lv = living(c), [done, all] = lv.p || [0, 0], need = needs(c);
  const left = c.sh_at && c.sh_at * 1000 > Date.now();
  app.append(el("h1", { text: c.name }), scene(c),
    el("div", { class: "csheet", id: "csheet" },
      el("div", { class: "chead" },
        el("div", { class: "r" }, el("h2", { class: "cname", text: `${c.n}، ${c.name}` }), el("span", { class: "sp" }),
          el("span", { class: "tag" }, ic("shield"), left ? cd(c.sh_at, "") : "مش معروف"),
          el("span", { class: "tag" + (need === "bad" ? " bad" : need ? " warn" : c.open ? " ok" : ""), text: need ? "محتاجاك" : c.job ? "شغالة" : c.open ? "مفتوحة" : "مقفولة" })),
        c.gn && c.gn !== c.name ? el("div", { class: "mu small", text: `اسمها في اللعبة «${c.gn}»` }) : null,
        all ? el("div", { class: "r prog" }, pbar(done, all), el("small", { class: "mu", text: `خلّصت ${done} من ${all} النهارده` })) : null),
      el("div", { class: "cbody", id: "cbody" })));
  castleBody();
}
function pbar(done, all) { return el("span", { class: "pbar" }, el("i", { style: `width:${Math.round(done / (all || 1) * 100)}%` })); }

function castleBody() {
  const body = document.getElementById("cbody");
  if (!body) return;
  const c = cur;
  body.replaceChildren();
  body.append(...({ home: castleHome, log: castleLog, stats: castleRes }[tab] || (() => []))(c).filter(Boolean));
  if (tab === "set") settings(c); else if (tab === "ev") events(c); else if (tab === "stats") stats(c);
  // settings / events / stats write on «app» (their own code): what they wrote goes in the castle's sheet
  const side = document.getElementById("csheet");
  while (side.nextSibling) body.append(side.nextSibling);
}
function castleTab(to) { tab = to; buzz(); forward = true; draw(); }

function openPlace(key) {
  SC.sel = key;
  stopWalk();
  const p = PLACES[key];
  SC.x = p[1]; SC.y = p[2];
  buzz();
  put(UI.motion === "off" ? 0 : .6);
  drawPins(); drawHud();
  if (tab !== "home") { tab = "home"; frame(); }
  castleBody();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function alertCard(c) {
  const al = living(c).al || (c.dg ? { kind: "bad", title: "خطر على القلعة", text: "تجسس أو هجوم في آخر ربع ساعة", do: "" } : null);
  if (!al) return null;
  const btn = al.do === "daily" ? ["كمّل المهام", `x-dy-${c.n}`] : ["حط درع", `x-sh-${c.n}`];
  return el("div", { class: "stop " + al.kind }, el("h3", {}, ic("warn"), al.title), el("p", { text: al.text }),
    el("div", { class: "r" }, el("button", { class: "btn white", text: btn[0], onclick: () => run(btn[1]) }),
      el("button", { class: "btn clear", text: "شوف حصل إيه", onclick: () => castleTab("log") })));
}

function castleHome(c) {
  const n = c.n;
  const top = [alertCard(c),
    c.job ? el("div", { class: "jobline" }, el("span", { class: "pulse" }), `شغال: ${c.job}${c.pg ? " — " + c.pg : ""}`) : null,
    c.phone ? el("div", { class: "jobline", text: "إيدك عليها: البوت مش بيعمل فيها حاجة لوحده، والخطر بيوصلك." }) : null,
    el("div", { class: "r acts" },
      c.open ? el("button", { class: "btn main", onclick: () => run(`x-cl-${n}`, `تقفل نسخة ${c.name}؟`) }, ic("door"), "اقفل القلعة")
             : el("button", { class: "btn main", onclick: () => run(`x-op-${n}`) }, ic("door"), "افتح القلعة"),
      el("button", { class: "btn", onclick: () => run(`x-dy-${n}`) }, ic("play"), "جولة دلوقتي"),
      el("button", { class: "btn", "aria-label": "وقّف كل اللي شغال عليها", onclick: () => run(`x-so-${n}`, `توقّف كل اللي شغال على ${c.name}؟ (النسخة تفضل مفتوحة)`) }, ic("stop")))];
  if (SC.sel) return [...top, ...placePage(c, SC.sel)];
  return [...top, el("button", { class: "btn wide", onclick: () => gatherTeams(n) }, ic("crown"), "أبطال الجمع في القلعة دي"),
    el("h3", { class: "htitle", text: "مباني القلعة" }),
    ...Object.entries(PLACES).map(([k, p]) => {
      const [on, all] = placeCount(c, k);
      return el("button", { class: "prow", onclick: () => openPlace(k) }, face(k, 46),
        el("span", { class: "grow" }, el("b", { text: p[0] }), el("small", { class: "mu", text: all ? `${on} من ${all} شغالين` : (living(c).pl || {})[k] || "أوامرها" })), ic("chev"));
    }),
    el("h3", { class: "htitle", text: "رفيقك" }), friendBox()];
}

function placeCount(c, key) {
  const on = (D.dy || {}).o || [], sched = (D.dq || {}).c || [];
  const marks = [...PLACES[key][4].map((r) => ({ phone: !val(c, "phone"), daily: sched.includes(c.n), camp: !!val(c, "camp"), dice: !!val(c, "dice") }[r])).filter((x) => x != null),
                 ...PLACES[key][5].map((t) => on.includes(t))];
  return [marks.filter(Boolean).length, marks.length];
}

// a daily task: one switch for all the castles, and how it stands on this one today
const TASK_LABEL = (i) => { for (const [, , ts] of DAILY) for (const [k, label] of ts) if (k === i) return label; return ""; };
function taskName(label) { return label.replace(/^[^\p{L}\p{N}«]+/u, "").split(" (")[0].trim(); }
function taskTip(label) { return (label.match(/\((.+)\)\s*$/) || [])[1] || ""; }
function taskSwitch(i) {
  const x = el("input", { type: "checkbox" }), dy = D.dy || (D.dy = { b: [], o: [] });
  x.checked = dy.o.includes(i);
  x.addEventListener("change", () => {
    const want = x.checked;
    x.checked = !want;                                     // stays as it is until the bot says so
    run("x-dtf-" + i, null, (texts) => {
      if (texts.some((t) => t.startsWith("⚠"))) return;
      dy.o = want ? [...dy.o.filter((k) => k !== i), i] : dy.o.filter((k) => k !== i);
      x.checked = want;
    });
  });
  return el("label", { class: "sw" }, x, el("span"));
}
function taskRow(c, i) {
  const label = TASK_LABEL(i), st = (living(c).t || {})[i];
  const words = st ? st[1] : i === 16 || i === 17 ? "بيشتغل طول ما النسخة مفتوحة" : "";
  const more = dailyOptions(i, label, D.dy || {});
  const line = el("div", { class: "row" }, el("div", { class: "lbl" },
      el("span", {}, taskName(label), GOLD_TASKS[i] ? el("span", { class: "goldtag", text: GOLD_TASKS[i] }) : null),
      el("small", { class: st && st[0] === "done" ? "ok" : "", text: [words, taskTip(label)].filter(Boolean).join(" · ") })), taskSwitch(i));
  return more.length ? el("div", {}, line, ...more) : line;
}

// each building's own routines and commands (the same codes as the commands' tab)
function placeRoutines(c, key) {
  const n = c.n, q = D.dq || { c: [] };
  const sched = () => {
    const x = el("input", { type: "checkbox" });
    x.checked = q.c.includes(n);
    x.addEventListener("change", () => { const want = x.checked; x.checked = !want;
      run(`x-dqc-${n}`, null, (t) => { if (t.some((w) => w.startsWith("⚠"))) return; q.c = want ? [...q.c, n] : q.c.filter((k) => k !== n); x.checked = want; }); });
    return el("label", { class: "sw" }, x, el("span"));
  };
  const goSet = (name) => () => { tab = "set"; draw(); openSec(name); };
  const at = {
    palace: () => [row("البوت عليها", "مقفول = إيدك عليها، والخطر بيوصلك برضه", invToggle(c, "phone")),
                   row("المهام اليومية في الجدول", q.o ? `كل يوم ${q.t.join(" · ")}` : "الجدول نفسه مقفول دلوقتي", sched()),
                   cmdGrid([["🔑 سجّل دخول", `x-lg-${n}`]]), cmdGridLocal([["🔄 فتح بالدور", () => go("turns")]])],
    mines: () => [cmdGrid([["🚚 سلّم دلوقتي", `x-dv-${n}`]]), cmdGridLocal([["📍 مين المستلم", goSet("المستلم")]])],
    tents: () => [cmdGrid([["🏕 صفّر", `x-zr-${n}`, "تبعت التشكيلات اللي فيها جنود للمعسكر لحد ما تتصفّر؟"], ["⏹ وقّف التصفير", `x-zx-${n}`]])],
    war_hall: () => [cmdGrid([["🌾 إغارة", `x-rd-${n}`], ["🔭 تجسس", `x-sc-${n}`], ["🎯 ضرب بالإحداثيات", "x-att"],
                              ["👑 خليها الرئيسية (اتبعني)", `x-fls-${n}`, "كل النسخ المفتوحة هتسيب اللي في إيديها وتنضم لحشود القلعة دي؟"]]),
                     cmdGridLocal([["⚙ إعداد الإغارة", goSet("الإغارة")]])],
    heroes: () => [cmdGrid([["🏇 ابدأ الفارس", `x-ks-${n}`], ["⏹ وقّف الفارس", `x-kx-${n}`]]), cmdGridLocal([["⚙ إعداد الفارس", () => castleTab("ev")]])],
    skirmish: () => [row("الحملات اليومية", "تعويض مجاني بس", toggle(c, "camp")), cmdGrid([["⚔ حملات دلوقتي", `x-cp-${n}`]])],
    watchtower: () => [row("مدة الدرع لما يجي خطر", null, choice(c, "shield", [["", `زي العام (${D.kinds[D.def.shield] || ""})`], ...Object.entries(D.kinds)])),
                       cmdGrid([["🛡 حط درع", `x-sh-${n}`]])],
    camel: () => [cmdGridLocal([["🐪 رعي الجمل", () => { openSeason(); go("season"); }]])],
    ship: () => [row("اليخت ومتجر لونا كل يوم", "من غير دينارات", toggle(c, "dice")), cmdGrid([["▶ ابدأ النرد", `x-ys-${n}`], ["⏹ وقّف النرد", `x-yx-${n}`]])],
    events: () => [cmdGrid([["🎴 بطاقات الحظ", `x-lcs-${n}`, "يصرف لحد 110,000 دهب على القلعة دي (الناقص من الشنطة)؟"], ["⏹ وقّف البطاقات", `x-lcx-${n}`]])],
  }[key];
  return at ? at() : [];
}
function placePage(c, key) {
  const p = PLACES[key], plate = (living(c).pl || {})[key], own = placeRoutines(c, key);
  return [el("div", { class: "r place" }, face(key, 54), el("span", { class: "grow" }, el("h3", { text: p[0] }), plate ? el("small", { class: "mu", text: plate }) : null),
            el("button", { class: "btn", text: "كل المباني", onclick: () => { SC.sel = ""; drawPins(); castleBody(); } })),
    own.length ? el("div", { class: "card" }, own) : null,
    p[5].length ? el("h3", { class: "htitle" }, "مهام كل يوم", el("small", { class: "mu", text: " المفتاح لكل القلاع" })) : null,
    p[5].length ? el("div", { class: "card" }, p[5].map((i) => taskRow(c, i))) : null];
}

function friendBox() {
  const name = el("input", { class: "search", maxlength: "14", value: friendName(), "aria-label": "اسم رفيقك" });
  name.addEventListener("change", () => { setUI("friendName", name.value.trim()); const s = (living(cur).s || [])[SC.step]; speak(s ? s[2] : "", s && s[3]); });
  return el("div", {}, el("div", { class: "r" }, Object.entries(FRIENDS).map(([k, [who]]) =>
    el("button", { class: "who" + (UI.friend === k ? " on" : ""), onclick: () => { UI.friendName = ""; setUI("friend", k); buzz(); const y = scrollY; draw(); scrollTo(0, y); } },
      friendPic(k), el("span", { text: who })))), name);
}

// «حصل إيه»: the last visit, a line for each building (a tap takes the companion there), then this castle's messages
function castleLog(c) {
  const steps = living(c).s || [];
  const out = [el("h3", { class: "htitle" }, steps.length ? `جولة ${hm(steps[0][1])} ` : "آخر جولة ",
                  el("small", { class: "mu", text: steps.length ? `${agoWords(steps[steps.length - 1][1])} · دوس على أي سطر يوديك له` : "" }))];
  if (!steps.length) out.push(el("p", { class: "note", text: c.lv ? "لسه مفيش جولة متسجلة للقلعة دي." : "بيانات الجولة بتيجي من البرنامج لما يرد." }));
  steps.forEach((s, i) => out.push(el("button", { class: "prow step" + (s[3] ? " bad" : "") + (i === SC.step ? " on" : ""), "data-step": String(i),
    onclick: () => { stopWalk(); window.scrollTo({ top: 0, behavior: "smooth" }); walk(i); } }, face(s[0], 46),
    el("span", { class: "grow", text: s[2] }), el("small", { class: "mu", text: hm(s[1]) }))));
  const mine = (D.m || []).filter((m) => m[0] === c.n).slice(-6).reverse();
  if (mine.length) {
    out.push(el("h3", { class: "htitle", text: "رسايلها" }), ...mine.map((m) => el("div", { class: "msg" + (kindOf(m) === "danger" ? " red" : "") },
      el("div", { class: "msg-head" }, el("span", { text: m[1] })), el("div", { class: "msg-text", text: m[2] }))));
  }
  out.push(el("button", { class: "btn wide", text: "كل رسايل القلعة دي", onclick: () => { only = c.n; go("msgs"); } }));
  return out;
}

// «الأرقام»: each resource now, against the reading of the day before, and its 7 days
const RES_KINDS = [["wheat", "القمح"], ["wood", "الخشب"], ["iron", "الحديد"], ["gold", "الدهب"]];
let resKind = "";
function bigNum(v) {
  const a = Math.abs(v);
  for (const [s, m] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) if (a >= s) return String(Math.round(v / s * (s === 1e9 ? 100 : 10)) / (s === 1e9 ? 100 : 10)) + m;
  return String(Math.round(v));
}
function castleRes(c) {
  const r = living(c).r || {}, have = RES_KINDS.filter(([k]) => (r[k] || []).some((v) => v != null));
  if (!have.length) return [];
  if (!have.some(([k]) => k === resKind)) resKind = have[0][0];
  const boxes = have.map(([k, name]) => {
    const known = r[k].filter((v) => v != null), d = known.length > 1 ? known[known.length - 1] - known[known.length - 2] : null;
    return el("button", { class: "box" + (k === resKind ? " on" : ""), onclick: () => { resKind = k; buzz(); const y = scrollY; castleBody(); scrollTo(0, y); } }, name,
      el("b", {}, el("bdi", { text: bigNum(known[known.length - 1]) })),
      !d ? el("small", { class: "mu", text: d == null ? "قراية واحدة" : "زي ما هو" }) : el("small", { class: d < 0 ? "dn" : "ok" }, el("bdi", { dir: "ltr", text: (d > 0 ? "+" : d < 0 ? "−" : "") + bigNum(Math.abs(d)) })));
  });
  return [el("h3", { class: "htitle" }, "الموارد ", el("small", { class: "mu", text: "الفرق عن القراية اللي قبلها" })), el("div", { class: "boxes" }, boxes),
          el("h3", { class: "htitle", text: `${RES_KINDS.find(([k]) => k === resKind)[1]} في آخر 7 أيام` }), curve(r[resKind])];
}
// the oldest on the right, as he reads; a day that was not read is left out
function curve(days) {
  const pts = days.map((v, i) => [i, v]).filter(([, v]) => v != null);
  if (pts.length < 2) return el("p", { class: "note", text: "لسه مفيش قرايات كفاية للرسم." });
  const vs = pts.map(([, v]) => v), pad = (Math.max(...vs) - Math.min(...vs)) * .12 || Math.max(...vs) * .05 || 1;
  const lo = Math.max(0, Math.min(...vs) - pad), hi = Math.max(...vs) + pad;
  const X = (i) => 356 - i * 332 / (days.length - 1), Y = (v) => 138 - (v - lo) / (hi - lo) * 104;
  const line = pts.map(([i, v]) => `${X(i)} ${Y(v)}`).join("L"), first = pts[0][0], last = pts[pts.length - 1][0];
  const s = svg("svg", { viewBox: "0 0 380 172", class: "curve", role: "img", "aria-label": "آخر 7 أيام" });
  s.append(svg("path", { d: `M${line}L${X(last)} 138L${X(first)} 138Z`, class: "area" }), svg("path", { d: `M${line}`, class: "line" }));
  const today = (D.now || Date.now() / 1000) * 1000;
  pts.forEach(([i, v], k) => {
    s.append(svg("circle", { cx: X(i), cy: Y(v), r: 4 }));
    if (k === 0 || k === pts.length - 1 || v === Math.max(...vs)) s.append(svg("text", { x: X(i), y: Y(v) - 10, class: "val" }, bigNum(v)));
  });
  days.forEach((_, i) => {
    const t = new Date(today - (days.length - 1 - i) * 86400000);
    s.append(svg("text", { x: X(i), y: 162 }, i === days.length - 1 ? "النهارده" : ["حد", "اتنين", "تلات", "أربع", "خميس", "جمعة", "سبت"][t.getDay()]));
  });
  return s;
}

// ---------------------------------------------------------------- all the castles
// how the castle looks from outside (the user, 2026-12-25): the app sends the pictures sealed («/pagelooks»), kept on this phone
// only; a castle not photographed yet shows a corner of the city
function lookOf(c) {
  const p = LOOKS.looks && LOOKS.looks[c.n];
  return p ? `background-image:url(data:image/webp;base64,${p});background-size:cover;background-position:center` : "";
}
function castleTile(c) {
  const lv = living(c), al = lv.al, need = needs(c), steps = lv.s || [], [done, all] = lv.p || [0, 0];
  const keys = Object.keys(PLACES), key = keys[c.n % keys.length];       // its own corner, always the same
  const words = c.dg ? "خطر عليها دلوقتي" : al ? al.title : c.job ? c.job + (c.pg ? " — " + c.pg : "") : c.phone ? "إيدك عليها"
    : steps.length ? `${c.open ? "مفتوحة" : "مقفولة"} · آخر جولة ${agoWords(steps[steps.length - 1][1])}` : c.open ? "مفتوحة" : "مقفولة";
  return el("button", { class: "ctile" + (need ? " " + need : "") + (c.open ? " open" : ""),
      onclick: () => { cur = c; tab = "home"; edits = {}; go("castle"); } },
    el("span", { class: "im", style: lookOf(c) || crop(key, 200, 112, .34) }), el("span", { class: "no", text: String(c.n) }),
    c.sh_at && c.sh_at * 1000 > Date.now() ? el("span", { class: "sh" }, ic("shield"), cd(c.sh_at, "")) : null,
    el("span", { class: "tx" }, el("b", { text: c.name }), el("small", { class: "mu", text: words }),
      all ? el("span", { class: "r" }, pbar(done, all), el("small", { class: "mu", text: `${done}/${all}` })) : null));
}
function homeHead() {
  const need = D.a.filter((c) => needs(c)).length, nx = D.nx && D.nx * 1000 > Date.now() ? D.nx : 0;
  const q = D.dq || {};
  return el("div", { class: "hhead" },
    el("div", { class: "r" }, el("h2", { class: "htop", text: "قلاعك" }), need ? el("span", { class: "tag bad", text: need === 1 ? "واحدة محتاجاك" : `${need} محتاجينك` }) : null,
      el("span", { class: "sp" }), el("button", { class: "btn icon", "aria-label": "نهار أو ليل", onclick: flipLook }, ic(isNight() ? "sun" : "moon"))),
    el("button", { class: "home-sum", onclick: relayOn() ? () => refresh(false) : null,
      text: `${D.a.filter((c) => c.open).length} من ${D.a.length} مفتوحة · ${q.r ? "جولة شغالة" : q.o ? (nx ? `الجولة الجاية ${hm(nx)}` : "الجدول شغال") : "الجدول واقف"} · اتحدّثت ${D.at || "—"}` }),
    el("div", { class: "r acts" },
      el("button", { class: "btn main", onclick: () => run("x-dqa-1", "تبدأ جولة المهام اليومية دلوقتي على قلاع الجدول؟") }, ic("play"), "ابدأ جولة"),
      el("button", { class: "btn", onclick: () => run("x-stop", "توقّف كل حاجة شغالة دلوقتي؟") }, ic("stop"), "وقّف الكل")));
}

// ---------------------------------------------------------------- day and night
function isNight() { return UI.look === "night" || (UI.look === "auto" && !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches)); }
function flipLook() {
  setUI("look", isNight() ? "day" : "night");
  buzz();
  if (page === "castle") drawHud(); else { const y = scrollY; draw(); scrollTo(0, y); }
}
