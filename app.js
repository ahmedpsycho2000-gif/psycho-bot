// The «🏰 القلاع» page inside Telegram (a Mini App). It holds no data: the bot puts the castles in the link's
// «#d=...» part (never sent to the server that serves this file). Changes go back with Telegram.WebApp.sendData
// (keyboard button) or as «/start <code>» in the bot's chat (CMD button; remote/mini_app.py reads the codes).
// Everything is drawn with textContent (names and messages are never read as HTML).
"use strict";

// Telegram's script defines WebApp in any browser too; inside Telegram its platform is known
const W = window.Telegram && window.Telegram.WebApp;
const tg = W && W.platform && W.platform !== "unknown" ? W : null;
const app = document.getElementById("app");
const saveBtn = document.getElementById("save");
let D = null;            // what the bot sent
let page = "home";       // home | list | castle | msgs | all | reports | general | season | turns
let back = [];           // the pages to go back to
let cur = null;          // the castle open now
let tab = "home";        // home (the living castle) | set | ev (the seasonal events) | stats | log
let only = 0;            // «📨 الرسايل»: 0 = all castles, else one castle's number
let edits = {};          // key -> new value, for the castle open now

function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}

async function readHash() {
  // «#d=<base64url JSON>», or «#z=» = the same raw-deflated (a long one); Telegram may add «&tgWebApp...=» after it
  const part = location.hash.slice(1).split("&").find(p => p.startsWith("d=") || p.startsWith("z="));
  if (!part) return null;
  try {
    let b = part.slice(2).replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    let bytes = Uint8Array.from(atob(b), c => c.charCodeAt(0));
    if (part[0] === "z") {
      const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      bytes = new Uint8Array(await new Response(s).arrayBuffer());
    }
    const data = JSON.parse(new TextDecoder().decode(bytes));
    return data && data.v === 1 && Array.isArray(data.a) ? data : null;
  } catch (e) {
    return null;
  }
}

function either(a, b) { return a == null ? b : a; }   // no «??»: older phones
function fmt(m) { return m == null ? "—" : `${m}M`; }

// ---------------------------------------------------------------- pages
// ---------------------------------------------------------------- «🎨 شكل التطبيق» (2026-12-14: «اعمله custmoise»)
// kept on this phone only (localStorage), nothing goes to the app
const THEMES = {                                        // name -> its colour by day, by night
  blue: ["أزرق", "#2356a8", "#6fa3f5"], gold: ["دهبي", "#8a5a00", "#ffcf6b"], green: ["أخضر", "#137a49", "#4fd08f"],
  red: ["أحمر", "#a8261b", "#ff8a7a"], purple: ["بنفسجي", "#6533c2", "#b98cff"],
};
const TILES = [["all", "swords", "أوامر لكل القلاع"], ["turns", "turn", "فتح بالدور"], ["reports", "chart", "الحالة والتقارير"],
               ["list", "grid", "تعديل قلعة"], ["msgs", "mail", "الرسايل"], ["season", "cal", "أحداث موسمية"],
               ["dangers", "shield", "سجل الخطر"], ["rank", "cup", "مقارنة القلاع"], ["daily", "log", "المهام اليومية"],
               ["heroes", "crown", "أبطال الجمع"]];
const UI_KEY = "psy.ui";
let UI = { look: "day", accent: "blue", friend: "cam", friendName: "", size: 1, motion: "on", buzz: true, live: 5, start: "home", tiles: ["all", "turns", "reports", "list", "dangers", "rank", "daily", "heroes"], compact: false };
try { UI = { ...UI, ...JSON.parse(localStorage.getItem(UI_KEY) || "{}") }; } catch (e) { /* first time */ }
if (!UI.dailyTile) { UI.tiles = [...UI.tiles.filter((t) => t !== "daily"), "daily"]; UI.dailyTile = 1; }   // «📋 المهام اليومية» once
if (!UI.heroesTile) { UI.tiles = [...UI.tiles.filter((t) => t !== "heroes"), "heroes"]; UI.heroesTile = 1; }   // «أبطال الجمع» once (2026-12-26)

function applyUI() {
  const t = THEMES[UI.accent] || THEMES.blue, night = isNight();
  document.documentElement.style.setProperty("--accent", t[night ? 2 : 1]);
  document.documentElement.classList.toggle("night", night);
  const bg = night ? "#141b29" : "#ffffff", meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", bg);
  if (tg) try { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } catch (e) { /* old Telegram */ }
  document.body.classList.toggle("calm", UI.motion === "off");
  document.body.classList.toggle("soft-motion", UI.motion === "soft");
  document.body.classList.toggle("compact", !!UI.compact);
  app.style.zoom = String(UI.size);
}

function setUI(key, value) {
  UI[key] = value;
  try { localStorage.setItem(UI_KEY, JSON.stringify(UI)); } catch (e) { /* private mode */ }
  applyUI();
  if (key === "live") liveTimer();
}

function uiBox() {
  const pick = (key, options) => {
    const sel = el("select", {});
    for (const [v, label] of options) {
      const o = el("option", { value: String(v), text: label });
      if (String(UI[key]) === String(v)) o.selected = true;
      sel.append(o);
    }
    sel.addEventListener("change", () => {
      const v = sel.value, num = Number(v);
      setUI(key, v === "true" ? true : v === "false" ? false : isNaN(num) || v === "" ? v : num);
      buzz();
    });
    return sel;
  };
  const colours = el("div", { class: "swatches" }, Object.entries(THEMES).map(([id, [name, day, nightHex]]) =>
    el("button", { class: "swatch" + (UI.accent === id ? " on" : ""), title: name, "aria-label": name, style: `background:${isNight() ? nightHex : day}`,
                   onclick: () => { setUI("accent", id); buzz(); draw(); } })));
  const tiles = el("div", { class: "chips" }, TILES.map(([id, icon, label]) => {
    const on = UI.tiles.includes(id);
    return el("button", { class: "chip" + (on ? " on" : ""), text: label, onclick: () => {
      setUI("tiles", on ? UI.tiles.filter((x) => x !== id) : [...UI.tiles, id]); buzz(); draw(); } });
  }));
  return section("🎨", "شكل التطبيق", `${isNight() ? "ليل" : "نهار"} · ${UI.motion === "off" ? "من غير حركة" : "بحركة"}`, [
    row("نهار أو ليل", null, pick("look", [["day", "نهار"], ["night", "ليل"], ["auto", "زي الموبايل"]])),
    row("اللون", null, null), colours,
    row("حجم الكلام", null, pick("size", [[0.9, "صغير"], [1, "عادي"], [1.1, "كبير"], [1.2, "كبير قوي"]])),
    row("الحركات", null, pick("motion", [["on", "شغالة"], ["soft", "خفيفة"], ["off", "مقفولة"]])),
    row("الاهتزاز مع اللمس", null, pick("buzz", [[true, "شغال"], [false, "مقفول"]])),
    row("التحديث المباشر", "بيجيب الحالة من البرنامج متشفّرة وهو مفتوح", pick("live", [[0, "مقفول"], [2, "كل 2 دقيقة"], [5, "كل 5 دقايق"], [10, "كل 10 دقايق"]])),
    row("يفتح على", null, pick("start", ROOTS.map(([id, , label]) => [id, label]))),
    row("كروت القلاع", null, pick("compact", [[false, "كبيرة"], [true, "صغيرة"]])),
    row("مربعات الرئيسية", "دوس عشان تظهر أو تختفي", null), tiles,
  ], false);
}

// ---------------------------------------------------------------- live: the castles as they are now, while it is open
let lastFresh = Date.now();
let liveId = 0;
function liveTimer() {
  clearInterval(liveId);
  if (UI.live > 0) liveId = setInterval(() => { if (!document.hidden && relayOn()) refresh(true); }, UI.live * 60000);
}
document.addEventListener("visibilitychange", () => {       // back to the app after a while: fresh at once
  if (!document.hidden && relayOn() && D && Date.now() - lastFresh > 3 * 60000) refresh(true);
});

// ---------------------------------------------------------------- the app's frame (2026-12-14: «حاسه web app اوي»)
// a fixed bar on top (title + back), five tabs at the bottom, pages that slide in; the pages draw their own «h1»,
// which the bar takes as its title
const ROOTS = [["home", "home", "الرئيسية"], ["list", "grid", "القلاع"], ["msgs", "mail", "الرسايل"],
               ["season", "cal", "الأحداث"], ["general", "set", "الإعدادات"]];
const UNDER = { castle: "list", all: "home", reports: "home", turns: "home", dangers: "home", rank: "home", daily: "home" };   // a page's tab
const bar = el("header", { class: "appbar" });
const nav = el("nav", { class: "tabbar" });
let forward = true;                                     // the slide's way

function openSeason() { cur = { n: 0, name: "كل الحسابات", s: seasonBlank() }; edits = {}; }

function tapTab(to) {
  if (Object.keys(edits).length) {                      // unsaved changes: asked first
    const ask = "فيه تعديلات ما اتحفظتش — تسيبها؟";
    if (tg) { tg.showConfirm(ask, (ok) => { if (ok) { edits = {}; tapTab(to); } }); return; }
    if (!confirm(ask)) return;
  }
  buzz();
  edits = {};
  if (to === "season") openSeason();
  if (to === "msgs") only = 0;
  back = [];
  forward = ROOTS.findIndex((r) => r[0] === to) >= ROOTS.findIndex((r) => r[0] === (UNDER[page] || page));
  page = to;
  draw();
}

function buzz() {
  if (!UI.buzz) return;
  try {
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
    else if (navigator.vibrate) navigator.vibrate(8);
  } catch (e) { /* no vibration here */ }
}

function frame() {
  const h = app.querySelector("h1");
  const title = h ? h.textContent : "";
  if (h) {
    const hr = h.parentNode && [...app.children].find((x) => x.tagName === "HR");
    h.remove();
    if (hr) hr.remove();
  }
  document.body.classList.toggle("bare", page === "home" || page === "castle");     // these two have their own top
  document.body.classList.toggle("on-castle", page === "castle");
  const root = !back.length;
  const live = relayOn() ? el("span", { class: "bar-side live" + (RL.src && RL.src.readyState === 1 ? " on" : ""),
                                         title: "متوصل بالبرنامج", text: "مباشر" }) : el("span", { class: "bar-side" });
  bar.replaceChildren(
    root || tg ? el("span", { class: "bar-side" }) : el("button", { class: "bar-back", "aria-label": "رجوع", onclick: () => { buzz(); goBack(); } }, ic("right")),
    el("div", { class: "bar-title", text: title }),
    live);
  const on = UNDER[page] || page;
  const tabs = page === "castle" ? CTABS : ROOTS, here = page === "castle" ? tab : on;        // a castle has its own five
  nav.replaceChildren(...tabs.map(([id, icon, label]) =>
    el("button", { class: "tab" + (id === here ? " on" : ""), "data-id": id, onclick: () => (page === "castle" ? castleTab(id) : tapTab(id)) },
      el("span", { class: "tab-ic" }, ic(icon)), el("span", { class: "tab-lbl", text: label }))));
  if (page === "msgs") markRead();
  badge();
  countUp();
  app.classList.remove("in-fwd", "in-back");
  void app.offsetWidth;                                 // the slide again
  app.classList.add(forward ? "in-fwd" : "in-back");
  forward = true;
}

// numbers on the home count up from 0 (with the motion on)
function countUp() {
  if (UI.motion !== "on") return;
  for (const b of app.querySelectorAll(".count")) {
    const m = b.textContent.match(/^(\d+)((?:\/\d+)?)$/);       // «3» or «2/4», never a time
    if (!m || +m[1] > 999) continue;
    const end = +m[1], rest = m[2], t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 500);
      b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))) + rest;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// a ripple where the finger touched
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest && e.target.closest("button");
  if (!b || UI.motion === "off") return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  const w = el("span", { class: "ripple", style: `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px` });
  b.append(w);
  setTimeout(() => w.remove(), 500);
});

function go(to) { back.push(page); page = to; forward = true; buzz(); draw(); }

// ---------------------------------------------------------------- 2026-12-14 «فيه عندك اضافات تانية؟» -> «اعملهم كلهم»
// live countdowns: the shield and the timers count down by the second
function cdText(at, pre) {
  const s = Math.max(0, Math.round(at - Date.now() / 1000));
  if (!s) return pre + "خلص";
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, two = (v) => (v < 10 ? "0" : "") + v;
  return pre + (h ? `${h}:${two(m)}:${two(x)}` : `${m}:${two(x)}`);
}
function cd(at, pre) { return el("bdi", { class: "cd", "data-at": String(at), "data-pre": pre || "", text: cdText(at, pre || "") }); }
setInterval(() => { for (const e of document.querySelectorAll(".cd")) e.textContent = cdText(+e.dataset.at, e.dataset.pre); }, 1000);

// «📨» shows how many messages came since it was last opened
const SEEN = "psy.seen";
function sig(m) { return m ? m[1] + "|" + String(m[2]).slice(0, 40) : ""; }
function unread() {
  const all = (D && D.m) || [];
  if (!all.length) return 0;
  const seen = localStorage.getItem(SEEN);
  if (seen == null) { localStorage.setItem(SEEN, sig(all[all.length - 1])); return 0; }
  let i = all.length - 1;
  while (i >= 0 && sig(all[i]) !== seen) i--;
  return Math.min(99, all.length - 1 - i);
}
function markRead() { const all = (D && D.m) || []; if (all.length) localStorage.setItem(SEEN, sig(all[all.length - 1])); }
function badge() {
  const tabEl = nav.querySelector('[data-id="msgs"]');
  if (!tabEl) return;
  const old = tabEl.querySelector(".badge");
  if (old) old.remove();
  const k = page === "msgs" ? 0 : unread();
  if (k) tabEl.append(el("span", { class: "badge", text: String(k) }));
}

// what a message is about (the filters of «📨» and the red line)
const KINDS = [["all", "الكل"], ["danger", "⚠ خطر"], ["raid", "🌾 إغارة"], ["dice", "🎲 نرد"], ["camp", "⚔ حملات"], ["knight", "🏇 الفارس"]];
const KIND_RE = { danger: /تجسس|هجوم|حشد|🔭|الشاشة الحمرا|جاي على/, raid: /إغارة|اغارة|🌾/, dice: /نرد|🎲|يخت/,
                  camp: /حمل(ة|ات)/, knight: /الفارس|🏇/ };
function kindOf(m) { return m && m[3] ? "danger" : Object.keys(KIND_RE).find((k) => KIND_RE[k].test(String(m[2]))) || ""; }

// the red screen: a spy or an attack coming (the user's rule: tell at once, drop everything)
let beepCtx = null;
function beep() {
  try {
    beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.45, 0.9].forEach((t) => {
      const o = beepCtx.createOscillator(), g = beepCtx.createGain();
      o.type = "square"; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, beepCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, beepCtx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, beepCtx.currentTime + t + 0.35);
      o.connect(g).connect(beepCtx.destination);
      o.start(beepCtx.currentTime + t); o.stop(beepCtx.currentTime + t + 0.4);
    });
  } catch (e) { /* no sound here */ }
}
function dangerScreen(text, rows) {
  const old = document.getElementById("danger");
  if (old) old.remove();
  const box = el("div", { class: "danger-screen", id: "danger" },
    el("div", { class: "danger-ic", text: "⚠" }),
    el("div", { class: "danger-title", text: "خطر!" }),
    el("div", { class: "danger-text", text }),
    el("div", { class: "grid" }, (rows || []).flat().map(([label, data]) =>
      el("button", { class: "cmd", text: label, onclick: () => { box.remove(); talk(data, null); } }))),
    el("button", { class: "big soft", text: "✓ شفته", onclick: () => box.remove() }));
  document.body.append(box);
  beep();
  try { if (navigator.vibrate) navigator.vibrate([700, 250, 700, 250, 1200]); } catch (e) { /* none */ }
}

function confirmAsk(q) {
  return new Promise((done) => { if (tg) tg.showConfirm(q, (ok) => done(!!ok)); else done(confirm(q)); });
}

// the home's chart: what came in each of the last 7 days (raids and campaigns), newest on the left (right to left)
function chart(g7) {
  const NS = "http://www.w3.org/2000/svg", W = 340, H = 150, top = 22, base = 122;
  const svgEl = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  };
  const max = Math.max(1, ...g7.map(([, a, b]) => a + b));
  const slot = W / g7.length, bw = Math.min(26, slot * 0.55);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg", role: "img", "aria-label": "المحصّل آخر 7 أيام" });
  const tip = el("div", { class: "chart-tip", text: "دوس على أي يوم تشوف أرقامه" });
  const bar = (x, y0, h, fill, roundTop) => {           // rounded only at the data end
    if (h <= 0) return null;
    const r = Math.min(4, h, bw / 2), y = y0 - h;
    const d = roundTop
      ? `M${x},${y0} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y0} Z`
      : `M${x},${y0} V${y} H${x + bw} V${y0} Z`;
    return svgEl("path", { d, fill });
  };
  svg.append(svgEl("line", { x1: 0, x2: W, y1: base, y2: base, class: "chart-base" }));
  const best = g7.reduce((bi, d, i) => (d[1] + d[2] > g7[bi][1] + g7[bi][2] ? i : bi), 0);
  g7.forEach(([day, raid, camp], i) => {
    const x = W - (i + 1) * slot + (slot - bw) / 2;    // the oldest on the right
    const scale = (base - top) / max, hr = raid * scale, hc = camp * scale;
    const g = svgEl("g", { class: "chart-col" });
    const b1 = bar(x, base, hr, "var(--accent)", !hc);
    const b2 = bar(x, base - hr - (hr && hc ? 2 : 0), hc, "var(--second)", true);   // a 2px gap between the two
    if (b1) g.append(b1);
    if (b2) g.append(b2);
    if (i === g7.length - 1 || i === best) {          // the numbers on today and the best day only
      g.append(svgEl("text", { x: x + bw / 2, y: base - hr - hc - 6, class: "chart-val", "text-anchor": "middle" },
                     `${Math.round(raid + camp)}M`));
    }
    g.append(svgEl("text", { x: x + bw / 2, y: base + 16, class: "chart-day", "text-anchor": "middle" }, day));
    g.append(svgEl("rect", { x: W - (i + 1) * slot, y: 0, width: slot, height: H, fill: "transparent" }));   // a big target
    g.addEventListener("click", () => {
      for (const c of svg.querySelectorAll(".chart-col")) c.classList.toggle("dim", c !== g);
      tip.textContent = `${day}: 🌾 الإغارة ${raid}M · ⚔ الحملات ${camp}M · المجموع ${Math.round((raid + camp) * 10) / 10}M`;
      buzz();
    });
    svg.append(g);
  });
  const week = g7.reduce((t, [, a, b]) => t + a + b, 0);
  return el("div", { class: "chart" },
    el("div", { class: "chart-head" }, el("b", { text: "📦 المحصّل آخر 7 أيام" }), el("span", { text: `${Math.round(week)}M خشب + قمح` })),
    el("div", { class: "legend" }, el("span", {}, el("i", { style: "background:var(--accent)" }), "الإغارة"),
                                   el("span", {}, el("i", { style: "background:var(--second)" }), "الحملات")),
    svg, tip);
}

// ---------------------------------------------------------------- 2026-12-14 (2): «اعملهم» + «تحسن الشكل وتسهل التعامل وتقلل الاخطاء»
// «⏭ الجاي»: the next timers of every castle in one list, counting down
function upcoming() {
  const now = Date.now() / 1000, items = [];
  for (const c of D.a) {
    for (const [what, , at] of (c.st && c.st.timers) || []) if (at && at > now) items.push([at, what, c]);
    if (!(c.st && c.st.timers && c.st.timers.length) && c.sh_at > now) items.push([c.sh_at, "🛡 الدرع بيخلص", c]);
  }
  if (!items.length) return [];
  items.sort((a, b) => a[0] - b[0]);
  return [el("div", { class: "chart" },
    el("div", { class: "chart-head" }, el("b", { text: "⏭ الجاي" }), el("span", { text: "أقرب المواعيد في كل القلاع" })),
    ...items.slice(0, 4).map(([at, what, c]) => el("div", { class: "next", onclick: () => { cur = c; tab = "stats"; edits = {}; go("castle"); } },
      el("span", { class: "next-what" }, el("b", { text: c.name }), " · ", what), cd(at, ""))))];
}

// the app not answering / no internet: said on top instead of the buttons failing one by one
let lastHeard = 0, lastFail = 0;
function banners() {
  const out = [];
  if (!navigator.onLine) out.push(el("div", { class: "banner", text: "📵 مفيش نت على الموبايل — بتشوف آخر بيانات اتحفظت." }));
  else if (relayOn() && lastFail > lastHeard) {
    const mins = lastHeard ? Math.round((Date.now() - lastHeard) / 60000) : 0;
    out.push(el("div", { class: "banner", onclick: () => refresh(false) },
      `⚠ البرنامج مش بيرد${mins ? ` من ${mins} دقيقة` : ""} — ممكن الكمبيوتر مقفول أو النت فاصل عنده. `, el("u", { text: "جرّب تاني" })));
  }
  return out;
}
window.addEventListener("online", () => { if (D && page === "home") draw(); });
window.addEventListener("offline", () => { if (D && page === "home") draw(); });

// «⭐ المفضلة»: hold a command's button half a second to pin it on the home (this phone only)
const FAV = "psy.fav";
function favs() { try { return JSON.parse(localStorage.getItem(FAV) || "[]"); } catch (e) { return []; } }
function toggleFav(label, code, ask) {
  let f = favs();
  const had = f.some((x) => x[1] === code);
  f = had ? f.filter((x) => x[1] !== code) : [...f, [label, code, ask || ""]].slice(-12);
  localStorage.setItem(FAV, JSON.stringify(f));
  buzz();
  toast(had ? "اتشال من المفضلة" : "⭐ اتضاف للمفضلة في الرئيسية");
}
function favBox() {
  const f = favs();
  if (!f.length) return [];
  return [el("div", { class: "group", text: "⭐ المفضلة" }), el("div", { class: "grid" }, f.map(([label, code, ask]) =>
    holdable(el("button", { class: "cmd", text: label, onclick: () => run(code, ask || null) }), label, code, ask)))];
}
function holdable(btn, label, code, ask) {
  let t = 0;
  const stop = () => clearTimeout(t);
  btn.addEventListener("pointerdown", () => { t = setTimeout(() => { btn.dataset.held = "1"; toggleFav(label, code, ask); if (page === "home") draw(); }, 550); });
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointerleave", stop);
  btn.addEventListener("click", (e) => { if (btn.dataset.held) { delete btn.dataset.held; e.stopImmediatePropagation(); } }, true);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  return btn;
}

// «🛡 سجل الخطر»
function dangers() {
  app.append(el("h1", { text: "🛡 سجل الخطر" }), el("hr"));
  const names = {};
  for (const c of D.a) names[c.n] = c.name;
  const rows = D.dl || [];
  if (!rows.length) app.append(el("p", { class: "note", text: "✅ مفيش تجسس ولا هجوم في آخر 7 أيام." }));
  const per = {};
  for (const [n] of rows) per[n] = (per[n] || 0) + 1;
  if (rows.length) {
    app.append(el("div", { class: "kpis" }, el("div", { class: "kpi" }, el("b", { text: String(rows.length) }), el("small", { text: "مرة في 7 أيام" })),
      ...Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, k]) =>
        el("div", { class: "kpi" }, el("b", { text: String(k) }), el("small", { text: names[n] || `#${n}` })))));
  }
  for (const [n, at, text] of rows) {
    app.append(el("div", { class: "msg red" },
      el("div", { class: "msg-head" }, el("span", { text: n ? `#${n} ${names[n] || ""}` : "البرنامج" }), el("span", { text: at })),
      el("div", { class: "msg-text", text })));
  }
}

// «🏆 مقارنة القلاع»: what each brought in the last 24 hours (wood + wheat)
function rank() {
  app.append(el("h1", { text: "🏆 مقارنة القلاع" }), el("hr"),
    el("p", { class: "sub", text: "خشب + قمح في آخر 24 ساعة (الإغارة والحملات)" }));
  const rows = D.a.map((c) => [c, c.g24 || 0]).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (D.slim || !rows.some((r) => r[1])) app.append(el("p", { class: "note", text: "مفيش أرقام لسه في آخر 24 ساعة." }));
  rows.forEach(([c, v], i) => {
    app.append(el("div", { class: "rank", onclick: () => { cur = c; tab = "stats"; edits = {}; go("castle"); } },
      el("span", { class: "rank-n", text: i < 3 && v ? ["🥇", "🥈", "🥉"][i] : String(i + 1) }),
      el("div", { class: "rank-body" },
        el("div", { class: "rank-top" }, el("b", { text: c.name }), el("bdi", { text: `${v}M` })),
        el("div", { class: "rank-bar" }, el("i", { style: `width:${Math.round(v / max * 100)}%` })))));
  });
}

// the bell's choices (sent to the app: it decides who rings)
const BELL_KINDS = [["shield", "🛡 الدرع قبل ما يخلص بنص ساعة"], ["kick", "🔑 طرد / دخول لوحده"], ["hang", "🧊 البرنامج أو اللعبة وقفت"],
                    ["ask", "❓ سؤال مستنيك"]];
function bellChoices() {
  if (!relayOn() || !D.vk || tg) return null;
  const b = D.bell || { k: [], q: null }, want = new Set(b.k);
  const hours = (v) => { const sel = el("select", {}); for (let h = 0; h < 24; h++) { const o = el("option", { value: String(h), text: `${h % 12 || 12} ${h < 12 ? "ص" : "م"}` }); if (h === v) o.selected = true; sel.append(o); } return sel; };
  const quietOn = el("input", { type: "checkbox" });
  quietOn.checked = !!b.q;
  const from = hours(b.q ? b.q[0] : 2), to = hours(b.q ? b.q[1] : 8);
  const boxes = BELL_KINDS.map(([id, label]) => {
    const x = el("input", { type: "checkbox", value: id });
    x.checked = want.has(id);
    return el("label", { class: "check" }, x, label);
  });
  return section("🔔", "الجرس يرن لإيه", "الخطر دايمًا" + (b.k.length ? ` + ${b.k.length}` : ""), [
    el("p", { class: "note", text: "⚠ الخطر (تجسس / هجوم) بيرن دايمًا، حتى في ساعات الهدوء." }),
    ...boxes,
    el("label", { class: "check" }, quietOn, "🌙 ساعات هدوء (مفيش رنّة غير للخطر)"),
    el("div", { class: "row2" }, el("span", { text: "من" }), from, el("span", { text: "لحد" }), to),
    el("button", { class: "big", text: "💾 احفظ اختيارات الجرس", onclick: () => {
      const k = boxes.map((l) => l.firstChild).filter((x) => x.checked).map((x) => x.value).join(",");
      talk(`/pagebell k=${k} q=${quietOn.checked ? `${from.value}-${to.value}` : "-"}`, null, () => refresh(true));
    } }),
  ], false);
}

// several castles at once (the list's «☑ اختار»)
let picking = false;
const picked = new Set();
async function runMany(key, label, ask) {
  const nums = [...picked].sort((a, b) => a - b);
  if (!nums.length) return toast("اختار قلعة واحدة على الأقل");
  if (!(await confirmAsk(`${label} على ${nums.length} ${nums.length > 2 && nums.length < 11 ? "قلاع" : "قلعة"}؟${ask ? "\n" + ask : ""}`))) return;
  const body = sheet(`⏳ ${label}: 0 من ${nums.length}`);
  const out = [];
  for (let i = 0; i < nums.length; i++) {
    const c = D.a.find((x) => x.n === nums[i]);
    try {
      const r = await relaySend(`/start x-${key}-${nums[i]}`);
      out.push(`#${nums[i]} ${c ? c.name : ""}: ${(r.texts[0] || "تمام").split("\n")[0]}`);
    } catch (e) {
      out.push(`#${nums[i]}: ⚠ ما وصلش للبرنامج`);
    }
    body.replaceChildren(el("p", { class: "wait", text: `⏳ ${label}: ${i + 1} من ${nums.length}` }),
                         ...out.map((t) => el("div", { class: "msg-text", text: t })));
  }
  body.querySelector(".wait").textContent = `✅ ${label}: خلص على ${nums.length}`;
  picking = false; picked.clear();
  if (page === "list") draw();
}

// the danger bell: the installed app asks the phone's push service for an address and gives it to the app
async function bellOn() {
  try {
    if ((await Notification.requestPermission()) !== "granted") return toast("⚠ لازم تسمح بالإشعارات للتطبيق ده");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && localStorage.getItem("psy.bell") !== D.vk) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(D.vk) });
    localStorage.setItem("psy.bell", D.vk);
    talk("/pagepush " + JSON.stringify(sub.toJSON()), null, () => draw());
  } catch (e) {
    toast("⚠ الموبايل ده ما رضيش يفعّل الجرس: " + (e.message || e));
  }
}
function bellBox() {
  if (!relayOn() || !D.vk) return null;
  if (tg) return el("p", { class: "note", text: "🔔 جرس الخطر (يرن والتطبيق مقفول) بيتفعّل من التطبيق المتثبّت على الموبايل، مش من جوه التليجرام." });
  if (!("PushManager" in window) || !navigator.serviceWorker) {
    return el("p", { class: "note", text: "🔔 المتصفح ده مش بيدعم جرس الخطر. على الآيفون: ثبّت التطبيق على الشاشة الرئيسية الأول (iOS 16.4 أو أحدث)." });
  }
  const on = localStorage.getItem("psy.bell") === D.vk && window.Notification && Notification.permission === "granted";
  return el("button", { class: "big " + (on ? "soft" : "bell"), text: on ? "🔔 جرس الخطر شغال — ابعت رنّة تجربة" : "🔔 فعّل جرس الخطر (يرن والتطبيق مقفول)",
                        onclick: bellOn });
}

function draw() {
  if (page !== "list") { const pb = document.getElementById("pickbar"); if (pb) pb.remove(); document.body.classList.remove("picking"); }
  app.replaceChildren();
  ({ home, list, castle, msgs, all: allCmds, reports, general, season, turns, dangers, rank, daily })[page]();
  frame();
  window.scrollTo(0, 0);
  backButton();
  saveButton();
}

// the home (city.js draws the castles): every castle as a piece of its city, then the everyday things
function home() {
  const goTile = { all: () => go("all"), turns: () => go("turns"), reports: () => go("reports"), list: () => tapTab("list"),
                   msgs: () => tapTab("msgs"), season: () => tapTab("season"), dangers: () => go("dangers"), rank: () => go("rank"), daily: () => go("daily"),
                   heroes: () => gatherTeams() };
  const tile = (icon, label, to) => el("button", { class: "tile", onclick: to }, el("span", { class: "tile-ic" }, ic(icon)), el("span", { text: label }));
  app.append(
    el("h1", { text: "P. S. Y. C. H. O BOT" }), homeHead(),
    ...banners(),
    ...((D.dl || []).length && !D.a.some((c) => c.dg) ? [el("button", { class: "cc-alert", onclick: goTile.dangers },
      ic("warn"), `خطر اتسجّل في آخر 7 أيام: ${D.dl.length} (آخرها ${D.dl[0][1]})`)] : []),
    el("div", { class: "ctiles" }, D.a.map(castleTile)),
    ...favBox(),
    el("div", { class: "group", text: "كل حاجة تانية" }),
    el("div", { class: "tiles small" }, TILES.filter(([id]) => UI.tiles.includes(id)).map(([id, icon, label]) => tile(icon, label, goTile[id]))),
    ...upcoming(),
    ...(D.g7 && D.g7.some(([, a, b]) => a + b > 0) ? [chart(D.g7)] : []),
    ...[relayOn() ? installBox() : null].filter(Boolean),
    el("p", { class: "note", text: relayOn() ? "🔒 الأوامر والحفظ بيروحوا للبرنامج متشفّرين ويرد عليك هنا."
                                             : "كل أمر بيتبعت للبوت في الشات وهو بيرد عليك هناك." }),
  );
}

let lf = "all";
const LFILTERS = [["all", "الكل"], ["open", "المفتوحة"], ["busy", "الشغالة"], ["closed", "المقفولة"]];
function list() {
  app.append(el("h1", { text: "🏰 القلاع" }), el("hr"));
  const search = el("input", { class: "search", type: "search", placeholder: "🔍 دوّر باسم القلعة أو رقمها" });
  app.append(el("div", { class: "chips" }, LFILTERS.map(([id, label]) =>
      el("button", { class: "chip" + (lf === id ? " on" : ""), text: label, onclick: () => { lf = id; buzz(); draw(); } })),
      ...(relayOn() ? [el("button", { class: "chip pick" + (picking ? " on" : ""), text: picking ? "✕ خلاص" : "☑ اختار كذا قلعة",
                                      onclick: () => { picking = !picking; picked.clear(); buzz(); draw(); } })] : [])),
    cmdGrid([["➕ نسخة جديدة + حساب جديد", "x-new"], ["🔄 ريفرش أسماء الكل", "x-nms"]]),
    search);
  search.addEventListener("input", () => {
    const q = search.value.trim();
    for (const card of app.querySelectorAll(".castle")) card.style.display = !q || card.dataset.key.includes(q) ? "" : "none";
  });
  const show = D.a.filter((c) => lf === "all" || (lf === "open" && c.open) || (lf === "busy" && c.job) || (lf === "closed" && !c.open));
  if (!show.length) app.append(el("p", { class: "note", text: "مفيش قلاع هنا." }));
  for (const c of show) {
    let x0 = 0, y0 = 0, swiped = false;
    const quick = el("div", { class: "quick" },
      el("button", { class: "cmd", text: "▶ افتح", onclick: (e) => { e.stopPropagation(); run(`x-op-${c.n}`); } }),
      el("button", { class: "cmd", text: "⏹ اقفل", onclick: (e) => { e.stopPropagation(); run(`x-cl-${c.n}`, `تقفل نسخة ${c.name}؟`); } }),
      el("button", { class: "cmd", text: "⛔ وقّف", onclick: (e) => { e.stopPropagation(); run(`x-so-${c.n}`, `توقّف كل اللي شغال على ${c.name}؟`); } }));
    const card = el("div", { class: "castle" + (picking && picked.has(c.n) ? " picked" : ""), "data-key": `${c.name} ${c.n}`,
      onclick: () => {
        if (swiped) { swiped = false; return; }
        if (picking) { picked.has(c.n) ? picked.delete(c.n) : picked.add(c.n); card.classList.toggle("picked"); buzz(); pickBar(); return; }
        cur = c; tab = "home"; edits = {}; go("castle");
      },
      ontouchstart: (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; },
      ontouchend: (e) => {
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        if (!picking && Math.abs(dx) > 60 && Math.abs(dy) < 40) { swiped = true; card.classList.toggle("swiped"); buzz(); }
      } },
      face((living(c).s || []).length ? living(c).s[living(c).s.length - 1][0] : "palace", 46),
      el("div", {},
        el("div", { class: "name", text: c.name }),
        el("div", { class: "meta", text: `#${c.n}${c.gn ? " · «" + c.gn + "»" : ""}${c.phone ? " · 📱 نسخة تليفون" : ""}` })),
      el("div", { class: "side" },
        el("div", {}, c.open ? "مفتوحة" : "مقفولة", el("span", { class: "dot" + (c.open ? " on" : "") })),
        el("div", {}, c.sh_at && c.sh_at * 1000 > Date.now() ? cd(c.sh_at, "🛡 ") : (c.left || ""))),
      ...(picking ? [] : [el("button", { class: "cmd namebtn", title: "ريفرش الاسم", text: "🔄",
                                         onclick: (e) => { e.stopPropagation(); run(`x-nm-${c.n}`); } })]),
      ...(c.job ? [el("div", { class: "job" }, el("span", { class: "pulse" }), `شغال: ${c.job}${c.pg ? " — " + c.pg : ""}`)] : []),
      ...(picking ? [] : [quick]));
    app.append(card);
  }
  if (!picking && show.length) app.append(el("p", { class: "note", text: "💡 اسحب كارت القلعة يمين أو شمال تظهرلك أزرار سريعة." }));
  pickBar();
}

function pickBar() {
  const old = document.getElementById("pickbar");
  if (old) old.remove();
  document.body.classList.toggle("picking", picking && page === "list");    // room under the last castle
  if (!picking || page !== "list") return;
  const k = picked.size;
  document.body.append(el("div", { class: "pickbar", id: "pickbar" },
    el("div", { class: "pick-count", text: k ? `اخترت ${k}` : "دوس على القلاع اللي عايزها" }),
    el("div", { class: "pick-btns" },
      el("button", { class: "cmd", text: "▶ افتح", onclick: () => runMany("op", "▶ افتح") }),
      el("button", { class: "cmd", text: "⏹ اقفل", onclick: () => runMany("cl", "⏹ اقفل") }),
      el("button", { class: "cmd", text: "🌾 إغارة", onclick: () => runMany("rd", "🌾 إغارة") }),
      el("button", { class: "cmd", text: "🛡 درع", onclick: () => runMany("sh", "🛡 حط درع") }),
      el("button", { class: "cmd danger", text: "⛔ وقّف", onclick: () => runMany("so", "⛔ وقّف اللي شغال", "النسخ تفضل مفتوحة.") }))));
}

// «🔁 روتيناتها»: every routine of this castle as one on/off line (the same keys as their own sections: one save)
function routinesBox(c) {
  const ks = knightSum(c);
  return section("🔁", "روتيناتها", [val(c, "phone") ? "✋ البوت مش عليها" : "🤖 البوت عليها",
                                    val(c, "camp") ? "⚔ حملات" : "", val(c, "dice") ? "🎲 نرد" : ""].filter(Boolean).join(" · "), [
    row("البوت عليها", "مقفول = إيدك عليها: مايفتحهاش ولا يقفلها ولا يشغّل روتين لوحده (الخطر بيوصلك)", invToggle(c, "phone")),
    row("⚔ الحملات اليومية", null, toggle(c, "camp")),
    row("🎲 النرد ومتجر لونا كل يوم", null, toggle(c, "dice")),
    row("🏇 شرف الفارس", ks, el("button", { class: "cmd soft", text: "⚙", onclick: () => { tab = "ev"; draw(); } })),
    row("🔄 تخصصه في «فتح بالدور»", jobsText(val(c, "jobs")), el("button", { class: "cmd soft", text: "⚙",
        onclick: () => openSec("تخصصه") })),
  ], true);
}

// a switch shown the other way round (on = the key false): «البوت عليها» is «phone» off
function invToggle(c, key) {
  const i = el("input", { type: "checkbox" });
  i.checked = !val(c, key);
  i.addEventListener("change", () => set(c, key, !i.checked, i.parentElement));
  return el("label", { class: "sw" + (key in edits ? " changed" : "") }, i, el("span"));
}

// ---------------------------------------------------------------- messages
let mf = "all";
function msgs() {
  const names = {};
  for (const c of D.a) names[c.n] = c.name;
  const pick = el("select", { class: "wide" });
  pick.append(el("option", { value: "0", text: "📨 رسايل الكل" }));
  for (const c of D.a) {
    const o = el("option", { value: String(c.n), text: `#${c.n} ${c.name}` });
    if (c.n === only) o.selected = true;
    pick.append(o);
  }
  pick.addEventListener("change", () => { only = parseInt(pick.value, 10) || 0; draw(); });
  const search = el("input", { class: "search", type: "search", placeholder: "🔍 دوّر في الرسايل" });
  app.append(el("h1", { text: "📨 الرسايل" }), el("hr"), pick,
    el("div", { class: "chips" }, KINDS.map(([id, label]) =>
      el("button", { class: "chip" + (mf === id ? " on" : ""), text: label, onclick: () => { mf = id; buzz(); draw(); } }))),
    search);
  search.addEventListener("input", () => {
    const q = search.value.trim();
    for (const m of app.querySelectorAll(".msg")) m.style.display = !q || m.textContent.includes(q) ? "" : "none";
  });
  const rows = (D.m || []).filter((m) => (!only || m[0] === only) && (mf === "all" || kindOf(m) === mf)).slice().reverse();
  if (!rows.length) app.append(el("p", { class: "note", text: mf === "all" ? "مفيش رسايل في آخر 24 ساعة." : "مفيش رسايل من النوع ده." }));
  for (const m of rows) {
    const [n, at, text] = m;
    app.append(el("div", { class: "msg" + (kindOf(m) === "danger" ? " red" : "") },
      el("div", { class: "msg-head" }, el("span", { text: n ? `#${n} ${names[n] || ""}` : "البرنامج" }), el("span", { text: at })),
      el("div", { class: "msg-text", text })));
  }
  app.append(el("p", { class: "note", text: `دي رسايل لحظة ما فتحت الصفحة (${D.at || ""}). آخر الرسايل كاملة في الشات.` }));
}

// ---------------------------------------------------------------- the encrypted relay (remote/relay.py)
// The user 2026-12-13: «اتعامل مع الmini app من غير ما يضطر يبعت للتليجرام سطر». The command goes to the app through
// ntfy.sh, AES-GCM encrypted with the key in this link's «#» (never on GitHub); the answer comes back here.
const RL = { key: null, keyId: "", src: null, wait: {}, parts: {}, since: Math.floor(Date.now() / 1000) - 5 };
const NTFY = "https://ntfy.sh";
// 2026-12-20 (the user: «ntfy مش شغال»): the link carries «u», the app's own box on this PC through a Cloudflare
// tunnel (remote/broker.py); the page asks it «anything new?» (a live stream does not pass the tunnel). No «u»: ntfy.sh.
function relayBase() { return (D && D.rl && D.rl.u) || NTFY; }

function relayOn() { return !!(D && D.rl && window.crypto && crypto.subtle && (D.rl.u || window.EventSource)); }

function unb64u(s) {
  let b = s.replace(/-/g, "+").replace(/_/g, "/");
  while (b.length % 4) b += "=";
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}

function b64u(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function squeeze(bytes, how) {
  const s = new Blob([bytes]).stream().pipeThrough(how === "in" ? new DecompressionStream("deflate-raw")
                                                                  : new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

async function rlKey() {
  if (!RL.key || RL.keyId !== D.rl.i) {
    RL.key = await crypto.subtle.importKey("raw", unb64u(D.rl.k), "AES-GCM", false, ["encrypt", "decrypt"]);
    RL.keyId = D.rl.i;
  }
  return RL.key;
}

async function rlPack(obj) {
  let plain = new TextEncoder().encode(JSON.stringify(obj));
  const z = typeof CompressionStream !== "undefined";
  if (z) plain = await squeeze(plain, "out");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ad = new TextEncoder().encode(D.rl.i);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ad }, await rlKey(), plain));
  return JSON.stringify({ v: 1, i: D.rl.i, n: b64u(iv), c: b64u(sealed), z: z ? 1 : 0 });
}

async function rlUnpack(body) {
  try {
    const env = JSON.parse(body);
    if (!env || env.v !== 1 || env.i !== D.rl.i) return null;
    const ad = new TextEncoder().encode(env.i);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(env.n), additionalData: ad }, await rlKey(), unb64u(env.c));
    return JSON.parse(new TextDecoder().decode(await squeeze(new Uint8Array(plain), "in")));
  } catch (e) {
    return null;                                     // not ours, or changed on the way
  }
}

// a big answer (the castles' data) comes in parts: put back together, then opened as one
function rlJoin(body) {
  let env;
  try { env = JSON.parse(body); } catch (e) { return body; }
  if (!env || env.of == null) return body;
  const got = RL.parts[env.re] = RL.parts[env.re] || [];
  got[env.p] = env.c;
  if (got.filter((x) => x != null).length < env.of) return null;
  delete RL.parts[env.re];
  return JSON.stringify({ v: 1, i: env.i, n: env.n, c: got.join(""), re: env.re });
}

async function rlPoll() {
  let since = String(RL.since - 20), pause = 0;          // a phone clock a little ahead of the PC's
  while (RL.src) {
    if (pause) await new Promise((r) => setTimeout(r, pause));
    try {
      const r = await fetch(`${relayBase()}/${D.rl.to}/poll?since=${encodeURIComponent(since)}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const got = await r.json();
      for (const m of got.m || []) await rlGot(m);
      if (got.last) since = got.last;
      pause = 0;
    } catch (e) { pause = Math.min((pause || 1000) * 2, 15000); }
  }
}

function rlListen() {
  if (RL.src) return;
  if (D.rl.u) { RL.src = { poll: true }; rlPoll(); return; }
  RL.src = new EventSource(`${NTFY}/${D.rl.to}/sse?since=${RL.since}`);
  RL.src.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch (e) { return; }
    rlGot(m);
  };
}

// one message from the relay (ntfy.sh's or our box's shape: {event, message})
async function rlGot(m) {
  if (!m || m.event !== "message" || !m.message) return;
  const whole = rlJoin(m.message);
  if (!whole) return;
  const obj = await rlUnpack(whole);
  if (obj) lastHeard = Date.now();
  if (obj && obj.al) return alerts(obj.al);           // the chat's alerts, now on the page too
  const w = obj && RL.wait[obj.re];
  if (!w) return;
  if (obj.data) { delete RL.wait[obj.re]; clearTimeout(w.timer); return w.done(obj); }
  w.texts.push(...(obj.texts || []));
  if (obj.inline) w.inline = obj.inline;
  if (!obj.more) { delete RL.wait[obj.re]; clearTimeout(w.timer); w.done({ texts: w.texts, inline: w.inline }); }
}

// the sealed text -> ntfy.sh, three tries: a phone back from sleep or changing network loses the first one (the user,
// 2026-12-16 21:53). The app takes one «q» once, so a try that did arrive is not done twice.
async function rlPost(body) {
  let why = "net";
  for (const pause of [0, 1500, 4000]) {
    if (pause) await new Promise((r) => setTimeout(r, pause));
    try {
      const r = await fetch(`${relayBase()}/${D.rl.ti}`, { method: "POST", body });
      if (r.ok) return;
      why = r.status === 429 ? "limit" : "net";
      if (why === "limit") break;
    } catch (e) { why = navigator.onLine === false ? "offline" : "net"; }
  }
  throw new Error(why);
}

// one command / answer -> the app; resolves with {texts, inline}, rejects after 25 s without an answer
async function relaySend(text) {
  rlListen();
  const q = b64u(crypto.getRandomValues(new Uint8Array(9)));
  const body = await rlPack({ t: Date.now(), q, x: text });
  return new Promise((done, fail) => {
    RL.wait[q] = { texts: [], inline: null, done, timer: setTimeout(() => { delete RL.wait[q]; fail(new Error("timeout")); }, 25000) };
    rlPost(body).catch((e) => {
      if (!RL.wait[q]) return;                          // answered or timed out meanwhile
      clearTimeout(RL.wait[q].timer); delete RL.wait[q]; fail(e);
    });
  });
}

// ---------------------------------------------------------------- the phone app (2026-12-14)
// «اعملي الـ mini app زي ابلكيشن علي التلفون … ويعرض اشعارات التليجرام»: the page is installed from the browser
// («Add to Home screen»); it keeps the last castles and its link (with the key) in this phone's own storage only,
// and asks the app for fresh data through the same encrypted relay when it opens.
const KEEP = "psy.data";
const standalone = !tg && !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches || navigator.standalone);

function keep() {
  try { if (D && D.rl) localStorage.setItem(KEEP, JSON.stringify(D)); } catch (e) { /* private mode */ }
}

function kept() {
  try { const d = JSON.parse(localStorage.getItem(KEEP) || "null"); return d && d.v === 1 && d.rl ? d : null; }
  catch (e) { return null; }
}

// the page keeps the link it first knew (the app's alerts know that one) but ALWAYS takes the newest box address: the
// tunnel's address changes at every app start, and an old one left the page stuck on old data (the user, 2026-12-20:
// «جايبلي اخر تحديث الساعة ٤ الا تلت»)
function mergeRl(old, now) {
  if (!old || daysOld(old.i) >= 7) return now || old;
  const u = (now && now.u) || old.u;
  return u ? Object.assign({}, old, { u }) : old;
}
function daysOld(id) { return (Date.now() / 60000 - parseInt(String(id).split(".")[0], 36)) / 1440; }

// fresh data from the app; the link stays the same for a week (the app sends the alerts to it), then the new one
async function refresh(quiet) {
  if (!relayOn()) return;
  bar.classList.add("loading");                       // a thin moving line under the top bar
  rlListen();
  const q = b64u(crypto.getRandomValues(new Uint8Array(9)));
  const body = await rlPack({ t: Date.now(), q, x: "/pagedata" });
  const got = await new Promise((done) => {
    RL.wait[q] = { texts: [], inline: null, done, timer: setTimeout(() => { delete RL.wait[q]; done(null); }, 30000) };
    rlPost(body).catch(() => done(null));
  });
  if (!got || !got.data || !Array.isArray(got.data.a)) {
    lastFail = Date.now();
    bar.classList.remove("loading");
    if (!quiet) toast("⚠ البرنامج ما ردش — بيعرض آخر بيانات اتحفظت عندك.");
    if (page === "home") draw();
    return;
  }
  bar.classList.remove("loading");
  lastFresh = lastHeard = Date.now();
  const old = D.rl;
  D = got.data;
  D.rl = mergeRl(old, D.rl);
  keep();
  if (page !== "castle" || !Object.keys(edits).length) {
    if (cur) cur = D.a.find((c) => c.n === cur.n) || cur;
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
  }
  if (!quiet) toast("✔ اتحدّثت");
  getLooks();
}

// the castles from outside (city.js lookOf): asked for after the data, sent again only when one changed
const LOOKS_KEY = "psy.looks";
let LOOKS = {};
try { LOOKS = JSON.parse(localStorage.getItem(LOOKS_KEY) || "{}") || {}; } catch (e) { /* first time */ }
async function getLooks() {
  let got = null;
  try { const r = await relaySend("/pagelooks " + (LOOKS.sig || "")); got = r && r.data; } catch (e) { return; }
  if (!got || !got.looks) return;
  LOOKS = got;
  try { localStorage.setItem(LOOKS_KEY, JSON.stringify(got)); } catch (e) { /* private mode or full */ }
  if (page === "home") { const y = window.scrollY; draw(); window.scrollTo(0, y); }
}

function toast(text, onclick) {
  const t = el("div", { class: "toast", text });
  if (onclick) t.addEventListener("click", () => { t.remove(); onclick(); });
  document.body.append(t);
  setTimeout(() => t.remove(), onclick ? 12000 : 3500);
}

// the chat's alerts: in «📨 الرسايل», a line on top, and the phone's own notification when the app is in the back
function alerts(items) {
  D.m = D.m || [];
  for (const [at, text, rows, danger] of items) {
    D.m.push(danger ? [0, at, text, 1] : [0, at, text]);
    if (danger) {
      dangerScreen(text, rows);
      if (document.hidden && window.Notification && Notification.permission === "granted" && navigator.serviceWorker) {
        navigator.serviceWorker.ready.then((r) => r.showNotification("⚠ خطر — P. S. Y. C. H. O", { body: text, tag: "psy-danger",
          renotify: true, requireInteraction: true, vibrate: [700, 250, 700, 250, 1200], icon: "icon-192.png" }));
      }
      continue;
    }
    if (rows && rows.length) {                           // a question with buttons (a shield, «🚚 سلّم دلوقتي»)
      const body = sheet(text);
      document.querySelector("#sheet .sheet-head span").textContent = "🔔 تنبيه";
      body.replaceChildren(el("div", { class: "msg-text", text }),
        el("div", { class: "grid" }, rows.flat().map(([label, data]) =>
          el("button", { class: "cmd", text: label, onclick: () => talk(data, null) }))));
    } else toast("🔔 " + text.split("\n")[0], () => { only = 0; go("msgs"); });
    if (document.hidden && window.Notification && Notification.permission === "granted" && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then((r) => r.showNotification("P. S. Y. C. H. O BOT", { body: text, tag: at + text.slice(0, 20) }));
    }
  }
  D.m = D.m.slice(-200);
  keep();
  if (page === "msgs") draw(); else badge();
}

function installBox() {
  if (tg) {
    // the same link (castles + the key in «#», never sent to GitHub) opened in the phone's browser, to install it
    const part = location.hash.slice(1).split("&").find((x) => x.startsWith("d=") || x.startsWith("z="));
    if (!part || !D.rl) return null;
    return el("button", { class: "big soft", text: "📲 ثبّته كتطبيق على الموبايل", onclick: () => {
      tg.showConfirm("هيفتح في متصفح الموبايل: من قايمة المتصفح اختار «Add to Home screen» / «تثبيت التطبيق». "
                     + "الرابط فيه مفتاح التشفير بتاعك — ماتبعتوش لحد.", (ok) => {
        if (ok) tg.openLink(location.origin + location.pathname + "#" + part);
      });
    } });
  }
  const box = el("div", {});
  if (!standalone) {
    box.append(el("button", { class: "big soft", text: "📲 ثبّته كتطبيق", onclick: () => {
      if (window.installPrompt) { window.installPrompt.prompt(); window.installPrompt = null; }
      else alert("من قايمة المتصفح (⋮ أو مشاركة) اختار «Add to Home screen» / «إضافة إلى الشاشة الرئيسية».");
    } }));
  }
  if (window.Notification && Notification.permission === "default") {
    box.append(el("button", { class: "big soft", text: "🔔 اسمح بإشعارات الموبايل", onclick: () =>
      Notification.requestPermission().then(() => draw()) }));
  }
  const bell = bellBox();
  if (bell) box.append(bell);
  box.append(el("button", { class: "big soft", text: "🔄 حدّث البيانات من البرنامج", onclick: () => refresh(false) }));
  return box;
}

// the bot's answer shown here (its buttons work here too, and a typed answer for the bot's questions)
function sheet(text, after) {
  closeSheet();
  const box = el("div", { class: "sheet", id: "sheet" });
  const body = el("div", {});
  const input = el("input", { class: "pw", placeholder: "اكتب ردك للبوت هنا", style: "direction:rtl" });
  const sendTyped = () => { const v = input.value.trim(); if (v) { input.value = ""; talk(v, null, after); } };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") sendTyped(); });
  box.append(el("div", { class: "sheet-head" }, el("span", { text: "🤖 رد البوت" }),
                el("button", { class: "sheet-x", text: "✕", onclick: closeSheet })),
             body, el("div", { class: "pwrow" }, input, el("button", { class: "cmd", text: "إرسال", onclick: sendTyped })));
  document.body.append(box);
  body.append(el("p", { class: "wait" }, text, el("span", { class: "dots" }, el("i"), el("i"), el("i"))));
  return body;
}

function closeSheet() { const s = document.getElementById("sheet"); if (s) s.remove(); }

// send one text to the app and show what it says; after(texts) runs when it answered
function talk(text, code, after) {
  const body = sheet("⏳ بيتبعت للبرنامج (مشفّر)...", after);
  relaySend(text).then((r) => {
    body.replaceChildren(...r.texts.map((t) => el("div", { class: "msg-text", text: t })));
    if (r.inline && r.inline.length) {
      body.append(el("div", { class: "grid" }, r.inline.flat().map(([label, data]) =>
        el("button", { class: "cmd", text: label, onclick: () => talk(data, null, after) }))));
    }
    // an email / password is next: the chat asked for it, one tap goes there
    if (D.bot && r.texts.some((t) => t.startsWith("🔒"))) {
      body.append(el("button", { class: "big", text: "↗ افتح شات البوت وكمّل", onclick: openChat }));
    }
    if (after) after(r.texts);
  }).catch((e) => {
    if (e.message === "timeout") lastFail = Date.now();
    body.replaceChildren(el("div", { class: "msg-text", text: e.message === "timeout"
      ? "⚠ البرنامج ما ردش في 25 ثانية — ممكن يكون مقفول أو النت فاصل عنده."
      : e.message === "limit" ? "⚠ رسايل النهاردة على خدمة التوصيل (ntfy.sh) خلصت من شبكتك. ابعت الأمر من شات التليجرام لحد ما تتجدد."
      : e.message === "offline" ? "⚠ الموبايل مفيهوش نت دلوقتي. الأمر ما اتبعتش."
      : "⚠ الأمر ما اتبعتش: الموبايل ما وصلش لخدمة التوصيل (ntfy.sh) بعد 3 محاولات." }));
    if (e.message !== "timeout") body.append(el("button", { class: "cmd wide", text: "🔁 جرّب تاني", onclick: () => talk(text, code, after) }));
    if (code && D.bot && tg) body.append(el("button", { class: "cmd wide", text: "↗ ابعته من الشات بدل كده",
      onclick: () => { tg.openTelegramLink("https://t.me/" + D.bot + "?start=" + code); setTimeout(() => tg.close(), 400); } }));
  });
}

// ---------------------------------------------------------------- commands
// a button = the encrypted relay when the link has it (stays here); else t.me/<bot>?start=<code>: the chat gets
// «/start <code>» and the bot does the same as its own button. The password always goes the chat's way.
let lastRun = ["", 0];
function openChat() {
  const url = "https://t.me/" + D.bot;
  if (!tg) { window.open(url, "_blank"); return; }
  tg.openTelegramLink(url);
  setTimeout(() => tg.close(), 400);
}
function run(code, ask, after) {
  if (lastRun[0] === code && Date.now() - lastRun[1] < 4000) return toast("⏳ اتبعت خلاص — استنى الرد");   // a double tap
  const send = () => {
    lastRun = [code, Date.now()];
    if (relayOn() && !code.startsWith("p-")) return talk("/start " + code, code, after);
    if (!tg) { alert("(تجربة على الكمبيوتر) هيتبعت للبوت: /start " + code); return; }
    if (!D.bot) { tg.showAlert("مش عارف اسم البوت."); return; }
    tg.openTelegramLink("https://t.me/" + D.bot + "?start=" + code);
    setTimeout(() => tg.close(), 400);
  };
  if (!ask) return send();
  buzz();
  if (tg) tg.showConfirm(ask, ok => { if (ok) send(); });
  else if (confirm(ask)) send();
}

// commands that work on an open copy: a closed one asks first
const NEEDS_OPEN = /^x-(lcs|rd|nm|sc|dv|cp|sh|st|bd|sp|gc|ys|ks|yf)-\d+$/;
function cmdGrid(items) {
  return el("div", { class: "grid" }, items.map(([label, code, ask]) => {
    const n = +(String(code).match(/-(\d+)$/) || [])[1];
    const c = n && D && D.a.find((x) => x.n === n);
    const closed = c && !c.open && NEEDS_OPEN.test(code);
    const btn = el("button", { class: "cmd" + (closed ? " off" : ""), text: label, onclick: () =>
      run(code, closed ? `${c.name}: النسخة مقفولة دلوقتي. تبعت «${label}» برضه؟${ask ? "\n" + ask : ""}` : ask) });
    return holdable(btn, c && page === "castle" ? `${label} · ${c.name}` : label, code, ask);
  }));
}

function allCmds() {
  app.append(el("h1", { text: "⚔ أوامر لكل القلاع" }), el("hr"),
    el("button", { class: "big", text: "🔄 فتح بالدور (حسابات تختارها وعدد مع بعض)", onclick: () => go("turns") }),
    cmdGrid([["▶▶ افتح الكل بالتدريج", "x-oa"], ["⏹⏹ اقفل كل النسخ", "x-ca", "تقفل كل النسخ المفتوحة؟"],
             ["⚔ حملات على كل النسخ", "x-camp"], ["🎯 ضرب قلعة بالإحداثيات", "x-att"],
             ["🏕 صفّر كل النسخ المفتوحة", "x-zall", "تصفّر كل النسخ المفتوحة؟"], ["⏹ وقّف التصفير للكل", "x-zstop"],
             ["🏕 تصفير حساب معيّن", "x-zlist"],
             ["👣 اتبعني (اختار القلعة الرئيسية)", "x-fl"], ["⏹ وقّف اتبعني", "x-flx"],
             ["▶ اتبعني باختيارات البرنامج (قلعة أو اتنين)", "x-flg", "النسخ هتسيب اللي في إيديها وتتبع. نبدأ؟"],
             ["⚙ خيارات اتبعني", "x-flo"], ["🏛 حشود الرئيسية", "x-flh"],
             ["🪙 اتبعني: من غير دهب", "x-fln"],
             ["🪙 اتبعني: ميزانية 2,000 دهب", "x-flm", "تسمح لاتبعني يصرف لحد 2,000 دهب في كل مرة؟"],
             ["🪙 اتبعني: ميزانية 5,000 دهب", "x-fll", "تسمح لاتبعني يصرف لحد 5,000 دهب في كل مرة؟"],
             ["🔄 بعد اتبعني: كمّل الكل", "x-flr"], ["🛡 بعد اتبعني: صفّر + درع", "x-flz", "تصفّر النسخ اللي كانت بتتبع وتحط درع؟"],
             ["⏰ مواعيد الحملات", "x-cday"], ["📱 الحسابات المحجوزة", "x-held"],
             ["▶▶ افتح 3 مع بعض", "x-opna"], ["💪 افتح الكل حتى لو الجهاز اتضغط", "x-opf", "تفتح كل النسخ المقفولة من غير حد ومن غير ما تستنى الجهاز يهدى؟"], ["▶▶ افتح 5 مع بعض", "x-opnb"], ["➕ نسخة جديدة + حساب", "x-new"], ["🔁 نسخة جديدة: جرّب تاني بآخر بيانات", "x-nwa", "أعمل النسخة تاني بآخر بيانات كتبتها؟"], ["🔄 ريفرش أسماء الكل", "x-nms"], ["🔁 خيارات النقل", "x-mv"],
             ["📱 نسخ التليفون", "x-phl"], ["📌 مين تفضل مفتوحة", "x-styl"], ["🎓 علّم البوت صورة", "x-teach"], ["📚 اللي اتعلّم", "x-tgt"]]),
    el("p", { class: "note", text: "أوامر قلعة واحدة جوّه القلعة نفسها: 🏰 تعديل قلعة ← القلعة ← الإعدادات ← الأوامر." }));
}

function reports() {
  app.append(el("h1", { text: "📊 الحالة والتقارير" }), el("hr"),
    cmdGrid([["📊 الحالة", "x-stat"], ["📋 تقرير اليوم", "x-rep"], ["🛠 البوت صلّح إيه لوحده", "x-heal"], ["⚡ كل نسخة واكلة قد إيه", "x-load"], ["💰 كل الحسابات المفتوحة", "x-stall"],
             ["📦 المحصّل", "x-gain"], ["⏱ الجدول والتايمرات", "x-tmr"], ["📈 المهام (24 س)", "x-task"],
             ["⚠ الأخطاء", "x-err"], ["🔖 النسخة", "x-ver"], ["💾 نسخة احتياطية", "x-bak"]]));
}

function general() {
  app.append(el("h1", { text: "⚙ الإعدادات العامة" }), el("hr"), ...[bellBox(), bellChoices()].filter(Boolean), uiBox());
  const box = el("div", { class: "sec open" }, el("div", { class: "body" }));
  (D.tg || []).forEach(([word, label, on], i) => {
    const sw = el("input", { type: "checkbox" });
    sw.checked = !!on;
    sw.addEventListener("change", () => {
      const want = sw.checked;
      sw.checked = !want;                                  // stays as it is until the bot says so
      run(`x-t${i}-${want ? 1 : 0}`, `${want ? "تشغّل" : "تقفل"}: ${label}؟`, (texts) => {
        if (!texts.some((t) => t.startsWith("⚠"))) { D.tg[i][2] = want; sw.checked = want; }
      });
    });
    box.firstChild.append(row(label, null, el("label", { class: "sw" }, sw, el("span"))));
  });
  const waits = el("div", { class: "sec open" }, el("div", { class: "body" },
    row("⏳ لما حد يدخل على حساب", "أستنى ردك كام ثانية قبل ما أدخل عليه تاني", null),
    cmdGrid([10, 30, 60, 120].map((k) => [`${k} ث`, `x-kw-${k}`]))));
  app.append(receiverBox(), box, waits,
    cmdGrid([["⚙ كل الإعدادات في الشات", "x-set"], ["🌐 يوزر صفحة المتصفح", "x-web"], ["❓ كل الأوامر", "x-help"]]),
    el("p", { class: "note", text: "كل مفتاح بيتبعت للبوت لوحده، والبوت بيرد بالإعدادات بعد التغيير." }));
}

// ---------------------------------------------------------------- «📋 المهام اليومية» (accounts/daily.py, the user 2026-12-20)
// the user's groups, each folding open with «X من Y مفعل»; a switch goes to the bot at once (x-dtf-<task>)
const DAILY = [["📦", "جمع الصناديق", [[0, "🎁 صندوق الـVIP"], [1, "📅 صندوق الدخول اليومي (التسجيل)"], [2, "🏜 صناديق الحدث (العاصفة / التنين / الصقل)"], [3, "🎁 صناديق المهام اليومية (آخر الجولة + كل دخلة)"], [4, "🎁 صندوق الهدايا (HOT!)"]]], ["🗂", "اعدادات المهام", [[5, "⚔ خوض المواجهات (تمشيط كامل)"], [6, "🏛 التبرع (للقصر — لؤلؤ مرة)"], [7, "🪤 صنع أفخاخ (الحرفي البارع، كل 24 ساعة)"], [8, "🎖 شارات شرف الحلف (من زرار «مساعدة»، بتخلص لوحدها)"], [9, "🏥 معالجة الجنود الجرحى (عالج بالموارد، بعد المتمردين)"], [10, "🦸 السحب المتقدم للأبطال (المجاني + صندوق استلام)"], [11, "🤝 صفقات الحلف (1 حديد × 3، أي عضو)"], [12, "⚔ تدريب الجنود (~600 في كل معسكر فاضي + جمع ✓)"], [13, "⛲ أمنية (كل المجانية)"]]], ["🚢", "الاستثمار", [[14, "🚢 السفينة والاستثمار (دهب — يبدأ مقفول)"]]], ["🏪", "متجر الجمل", [[15, "🐫 متجر الجمل (موارد + تسريع بالدهب + جواهر)"]]], ["🧩", "اعدادات متفرقة", [[16, "🤲 مساعدة الحلف كل ما تظهر (زرار «مساعدة»، كل النسخ)"], [17, "🔄 نافذة تحديث اللعبة لو ظهرت (تأكيد لوحده، كل النسخ)"], [18, "⚔ المتمردين (أعلى مستوى، لحد 10 أو الطاقة تخلص)"], [19, "🌾 جمع الموارد (حبوب / خشب / حديد، بعد الصفقات)"], [20, "📺 مشاهدة الإعلانات (الـ 10 بتوع اليوم)"], [21, "🐪 عاصفة الصحراء (المهام الشخصية + استلام اللي خلص)"], [22, "🤝 التبرع للحلف (موارد، ضغطة طويلة)"], [23, "⛏ الاستكشاف (التنقيب: استلام + تنقيب جديد 20 ساعة)"], [24, "🎖 جائزة النشاط (صندوق التواجد + صندوق VIP + مهام الحلف)"], [25, "🙋 طلب مساعدة الحلف (تطوير مزرعة / منشرة / منجم بالموارد)"], [26, "🪤 ورشة الأفخاخ (350 فخ بالموارد)"], [27, "🎁 صندوق السحب العادي (المجاني، كل ما عداده يخلص)"]]]];
// what a task lets him choose (the daily page and the castle's buildings alike)
function dailyOptions(i, label, dy) {
  if (label.startsWith("⛲")) {                     // «نوع الأمنية»: x-dwk-0 wheat / 1 wood / 2 iron
    const kinds = ["🌾 قمح", "🪵 خشب", "⛏ حديد"].map((t, k) => [(dy.wk === k ? "✅ " : "") + t, "x-dwk-" + k]);
    return [cmdGrid(kinds)];
  }
  if (label.startsWith("⚔ المتمردين")) {           // the formation: x-drf-1..5
    const forms = [1, 2, 3, 4, 5].map((n) => [(dy.rf === n ? "✅ " : "") + "تشكيلة " + n, "x-drf-" + n]);
    return [cmdGrid(forms)];
  }
  if (label.startsWith("🐫")) {                     // «🐫 متجر الجمل»: its things with a tick each, and the gem packs
    return [
      el("button", { class: "cmd wide", text: "🐫 حاجات المتجر — علّم على اللي يشتريه", onclick: camelGoods }),
      cmdGrid([[((dy.cm || [])[0] ? "✅ " : "⛔ ") + "كروت الجواهر من الشنطة لو الجواهر خلصت", "x-dcm-0"],
               [((dy.cm || [])[1] ? "✅ " : "⛔ ") + "التحديث بالدهب بعد المجاني (50 ثم 100 ثم 150 ثم 200)", "x-dcm-1"]])];
  }
  if (label.startsWith("🌾 جمع الموارد")) {         // the tiles' level: x-dgl-1..9
    const lv = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [(dy.gl === n ? "✅ " : "") + "مستوى " + n, "x-dgl-" + n]);
    return [cmdGrid(lv), el("button", { class: "cmd wide", text: "🦸 فرق الجمع — لكل قلعة أبطالها", onclick: () => gatherTeams() })];
  }
  if (label.startsWith("🚢")) {                     // «🚢 السفينة»: x-dsd-N route, x-dsg-N gold
    const days = [1, 7, 14, 30].map((n, k) => [(dy.sd === k ? "✅ " : "") + n + " يوم", "x-dsd-" + k]);
    const gold = ["30K", "20K", "10K", "5K"].map((g, k) => [(dy.sg === k ? "✅ " : "") + g + " دهب", "x-dsg-" + k]);
    return [cmdGrid(days), cmdGrid(gold)];
  }
  return [];
}
function daily() {
  const dy = D.dy || { b: [], o: [] };
  app.append(el("h1", { text: "📋 المهام اليومية" }), el("p", { class: "sub", text: "مفتاح لكل مهمة — الجديد بيتضاف مهمة مهمة" }), el("hr"));
  for (const [icon, title, tasks] of DAILY) {
    const built = tasks.filter(([i]) => dy.b.includes(i));
    const on = built.filter(([i]) => dy.o.includes(i)).length;
    const soon = tasks.length - built.length;
    const sum = built.length ? `${on} من ${built.length} مفعل` + (soon ? ` · ${soon} جايين` : "") : "لسه بتتبني";
    app.append(section(icon, title, sum, tasks.map(([i, label]) => {
      if (!dy.b.includes(i)) return row(label, "لسه بتتبني", el("span", { class: "sum", text: "⏳" }));
      const sw = row(label, null, taskSwitch(i));
      const more = dailyOptions(i, label, dy);
      return more.length ? el("div", {}, sw, ...more) : sw;
    }), false));
  }
  const q = D.dq || { o: 0, t: ["02:30", "12:00", "22:00"], n: 5, c: [], r: 0, m: 10 };                                       // «🗓 الجدول» (gui/daily_sched.py): x-dqa-0 on/off, -1 now, -2 stop
  if (q) {
    const c = el("input", { type: "checkbox" });
    c.checked = !!q.o;
    c.addEventListener("change", () => run("x-dqa-0"));
    const many = [[1, "1"], [3, "3"], [5, "5"], [8, "8"], [0, "كلهم مرة واحدة"]].map(([n, t]) => [(q.n === n ? "✅ " : "") + (n ? t + " مع بعض" : t), "x-dqn-" + n]);
    const mins = [[10, "10 دقايق"], [15, "15 دقيقة"], [20, "20 دقيقة"], [0, "من غير حد"]].map(([n, t]) => [(q.m === n ? "✅ " : "") + t, "x-dqm-" + n]);
    const hours = [[2, "ساعتين"], [310, "3 ساعات و10"], [4, "4 ساعات"]].map(([n, t]) => [`⏰ كل ${t}`, "x-dqh-" + n]);
    const castles = D.a.map((a) => [(q.c.includes(a.n) ? "✅ " : "⬜ ") + `${a.n}. ${a.name}`, "x-dqc-" + a.n]);
    const at = el("input", { type: "text", value: q.t.join(" "), dir: "ltr" });
    const save = el("button", { class: "cmd wide", text: "⏰ احفظ المواعيد", onclick: () => relayOn()
      ? talk("/daily جدول مواعيد " + at.value.trim(), "dq-times") : toast("ابعتها في الشات: /daily جدول مواعيد 2:30 12:00 22:00") });
    app.append(section("🗓", "الجدول (لوحده كل يوم)", (q.o ? "شغال" : "مقفول") + (q.r ? " · جولة شغالة" : ""), [
      row("شغّل الجدول", "⏰ " + q.t.join(" · ") + " (في الصيفي بعدها بساعة)", el("label", { class: "sw" }, c, el("span"))),
      el("div", {}, at, save), cmdGrid(hours),
      el("div", { class: "sum", text: "⏱ أقصى وقت في القلعة (اللي ما لحقوش يبدأ بيه الجولة الجاية):" }), cmdGrid(mins),
      cmdGrid([["▶ جولة دلوقتي", "x-dqa-1"], ["⏹ وقّف الجولة", "x-dqa-2"]]),
      el("div", { class: "sum", text: "👥 يخلص كام قلعة مع بعض، وبعدين يفتح اللي بعدهم:" }), cmdGrid(many),
      el("div", { class: "sum", text: "🏰 القلاع:" }), cmdGrid(castles)], false));
  }
  const nums = D.a.map((c) => [`▶ ${c.n}. ${c.name}`, `x-dy-${c.n}`]);
  app.append(section("📒", "ورقة كل قلعة (خلص إيه وناقصها إيه)", "", [cmdGrid([["📒 كل القلاع", "x-dqs"],
    ...D.a.map((c) => [`${c.n}. ${c.name}`, `x-dqs-${c.n}`])])], false));                    // gui/daily_tools.sheet_text
  app.append(section("▶", "ابدأ المهام اليومية على قلعة", "", [cmdGrid(nums)], false));
}

// «متجر الجمل»'s things (accounts/camel_goods.py): the groups with their counts («/cameldata»), one opened at a time
// («/cameldata hero»: its pictures, names and switches), like the user's own example (2026-12-21)
async function camelAsk(text) {
  try { const r = await relaySend(text); return r && r.data; } catch (e) { return null; }
}
async function camelSay(text) {
  try { return (await relaySend(text)).texts[0] || ""; } catch (e) { toast("⚠ ما اتغيرتش — البرنامج ما ردش."); return ""; }
}
async function camelGoods() {
  if (!relayOn()) return run("x-dcg");
  const body = sheet("⏳ بجيب حاجات المتجر...");
  const got = await camelAsk("/cameldata");
  if (!got || !got.groups) return body.replaceChildren(el("div", { class: "msg-text", text: "⚠ البرنامج ما ردش — جرّب تاني." }));
  body.replaceChildren(...got.groups.map((g) => {
    const box = el("div", { class: "goods" });
    const sum = el("span", { class: "sum" });
    const all = el("button", { class: "link" });
    const count = () => { sum.textContent = `${g.on} / ${g.of}`; all.textContent = g.on === g.of ? "إلغاء التحديد" : "تحديد الكل"; };
    const fill = async () => {
      box.replaceChildren(el("p", { class: "wait", text: "⏳" }));
      const d = await camelAsk("/cameldata " + g.k);
      if (!d || !d.goods) return box.replaceChildren(el("div", { class: "msg-text", text: "⚠ البرنامج ما ردش — جرّب تاني." }));
      box.replaceChildren(...d.goods.map((t) => {
        const b = el("button", { class: "good" + (t.b ? " on" : "") },
          t.p ? el("img", { src: "data:image/jpeg;base64," + t.p, alt: "" }) : null, el("span", { text: t.n }));
        b.addEventListener("click", async () => {
          b.disabled = true;
          const said = await camelSay("/daily جمل " + t.i);
          b.disabled = false;
          if (!said) return;
          const on = said.includes("✅");
          if (on !== b.classList.contains("on")) g.on += on ? 1 : -1;
          b.classList.toggle("on", on);
          count();
        });
        return b;
      }));
    };
    all.addEventListener("click", async () => {
      const on = g.on !== g.of;
      if (!await camelSay(`/daily جمل ق ${g.k} ${on ? "كله" : "ولا"}`)) return;
      g.on = on ? g.of : 0;
      box.querySelectorAll(".good").forEach((b) => b.classList.toggle("on", on));
      count();
    });
    const head = el("button", { class: "link name", text: "◂ " + g.n });
    head.addEventListener("click", () => {
      const open = box.classList.toggle("open");
      head.textContent = (open ? "▾ " : "◂ ") + g.n;
      if (open) fill();
    });
    count();
    return el("div", {}, el("div", { class: "row" }, head, sum, all), box);
  }));
}

// «🦸 فرق الجمع» (accounts/gather_teams.py): each castle's own teams («/teamsdata 3»), in each its hero, what he gathers and his
// levels; a tap on the hero opens who can be picked there («/teamsdata 3 pick») (the user's video, 2026-12-26)
const GATHER_AT = [["food", "🌾 المزارع", "مزارع"], ["wood", "🪵 المناشر", "مناشر"], ["iron", "⛏ المناجم", "مناجم"]];
const moonsText = (m) => m === undefined ? "" : m > 5 ? "5 هلال + " + (m - 5) + " أحمر" : m ? m + " هلال" : "مش مجند في القلعة";
async function gatherTeams(first) {                     // first: the castle it opens on
  if (!relayOn()) return run("x-dhr");
  const body = sheet("⏳ بجيب الفرق...");
  const lost = () => el("div", { class: "msg-text", text: "⚠ البرنامج ما ردش — جرّب تاني." });
  const got = await camelAsk("/teamsdata");
  if (!got || !got.castles || !got.castles.length) return body.replaceChildren(lost());
  const box = el("div", {}), said = el("div", { class: "msg-text" });
  const name = (c) => `قلعة ${c.no}` + (c.n ? ` (${c.n})` : "");
  const castle = el("select", { "aria-label": "القلعة" }, ...got.castles.map((c) => el("option", { value: String(c.no), text: name(c) })));
  if (got.castles.some((c) => c.no === first)) castle.value = String(first);
  const face = (h, extra) => [h.p ? el("img", { src: "data:image/jpeg;base64," + h.p, alt: "" }) : null, el("span", { text: h.n }),
    el("span", { class: "sum", text: moonsText(h.m) }), extra ? el("span", { class: "sum", text: extra }) : null];
  const say = async (words) => {
    const t = await camelSay(`/daily فريق ${castle.value} ${words}`);
    if (!t) return;
    said.textContent = t;
    show();
  };
  const pick = async (words, used) => {
    box.replaceChildren(el("p", { class: "wait", text: "⏳" }));
    const d = await camelAsk(`/teamsdata ${castle.value} pick`);
    if (!d || !d.heroes) return box.replaceChildren(lost());
    box.replaceChildren(el("button", { class: "cmd", text: "⬅ الفرق", onclick: show }), el("div", { class: "goods open" },
      ...d.heroes.filter((h) => !used.includes(h.i)).map((h) => el("button", { class: "good" + (h.m === 0 ? " away" : ""), onclick: () => say(`${words} ${h.i}`) },
        ...face(h, [h.f ? "في التشكيلة " + h.f : "", h.g ? "أسرع في " + GATHER_AT.find((k) => k[0] === h.g)[1].slice(2).trim() : ""].filter(Boolean).join(" · "))))));
  };
  const level = (now, label, change) => {
    const s = el("select", { "aria-label": label }, ...[9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => el("option", { value: String(n), text: String(n) })));
    s.value = String(now);
    s.addEventListener("change", () => change(Number(s.value)));
    return s;
  };
  async function show() {
    const no = castle.value;
    box.replaceChildren(el("p", { class: "wait", text: "⏳" }));
    const d = await camelAsk("/teamsdata " + no);
    if (castle.value !== no) return;                   // another castle was chosen meanwhile
    if (!d || !d.teams) return box.replaceChildren(lost());
    const c = got.castles.find((x) => String(x.no) === no);
    c.n = d.teams.length;
    castle.selectedOptions[0].textContent = name(c);
    const used = d.teams.map((x) => x.i);
    box.replaceChildren(el("div", {},                  // (el leaves the empty ones out)
      d.teams.length ? null : el("p", { class: "wait", text: "مفيش فرق للقلعة دي لسه — بيبعت من التشكيلة 1." }),
      ...d.teams.map((x, i) => el("div", { class: "team" },
        el("button", { class: "good", "aria-label": "غيّر بطل فريق " + (i + 1), onclick: () => pick(`${i + 1} بطل`, used) }, ...face(x)),
        el("div", {}, el("div", { class: "head" }, el("b", { text: "فريق الجمع " + (i + 1) }),
            el("button", { class: "cmd danger", text: "🗑", "aria-label": "احذف فريق " + (i + 1), onclick: () => say(`${i + 1} حذف`) })),
          el("div", { class: "chips" }, ...GATHER_AT.map(([k, text, word]) =>
            el("button", { class: "chip" + (k === x.kind ? " on" : ""), text, onclick: () => say(`${i + 1} نوع ${word}`) }))),
          el("div", { class: "levels" }, el("span", { text: "من مستوى" }), level(x.hi, "يبدأ بمستوى", (n) => say(`${i + 1} مستوى ${n} ${Math.min(n, x.lo)}`)),
            el("span", { text: "لحد" }), level(x.lo, "ينزل لحد مستوى", (n) => say(`${i + 1} مستوى ${Math.max(n, x.hi)} ${n}`)))))),
      d.teams.length < d.most ? el("button", { class: "cmd wide", text: "➕ فريق جمع", onclick: () => pick("جديد", used) }) : null,
      d.auto ? el("button", { class: "cmd wide", text: "🤖 البوت يختار (من بره التشكيلات)", onclick: () => say("تلقائي") }) : null));
  }
  castle.addEventListener("change", () => { said.textContent = ""; show(); });
  body.replaceChildren(el("div", { class: "row" }, el("span", { text: "🦸 فرق الجمع:" }), castle), said, box);
  show();
}

// ---------------------------------------------------------------- «🔄 فتح بالدور» (accounts/turns.py)
const JOBS = [["s", "💰 الإحصائيات"], ["t", "📋 المهام اليومية"], ["d", "🎲 النرد"], ["k", "🏇 الفارس"], ["c", "⚔ الحملات"], ["r", "🌾 الإغارة"]];
const TURN_NEXT = { auto: "a", manual: "m" };
const TURN_CLOSE = { done: "d", time: "t", either: "e", never: "v" };

function jobsText(v) {
  const got = JOBS.filter(([j]) => (v || "").includes(j)).map(([, t]) => t);
  return got.length ? got.join("، ") : "فتح بس";
}

// one castle's «التخصص»: what it does when «فتح بالدور» opens it (saved with «💾 حفظ»)
function jobsBox(c) {
  const box = el("div", { class: "grid" });
  for (const [j, label] of JOBS) {
    const i = el("input", { type: "checkbox" });
    i.checked = (val(c, "jobs") || "").includes(j);
    i.addEventListener("change", () => {
      const now = JOBS.map(([x]) => x).filter((x) => x === j ? i.checked : (val(c, "jobs") || "").includes(x)).join("");
      set(c, "jobs", now, i.parentElement);
    });
    box.append(el("label", { class: "cmd" }, i, " " + label));
  }
  return box;
}

// the same as remote/mini_app.py turn_code
function turnCode(d) {
  let mask = 0;   // a bit per account number (exact up to 52 with plain numbers)
  for (const k of new Set(d.nums)) if (k >= 0 && k <= 52) mask += Math.pow(2, k);
  const jobs = d.jobs === "own" ? "o" : (d.jobs || "x");
  return `u${d.at_once}-${TURN_NEXT[d.next]}${TURN_CLOSE[d.close]}${d.minutes}-${jobs}-${d.loop ? 1 : 0}${mask.toString(36)}`;
}

function turns() {
  const t = D.turn || { nums: [], at_once: 3, next: "auto", close: "done", minutes: 60, jobs: "own", loop: false, on: false, st: "" };
  const d = { ...t, nums: [...t.nums] };
  const sel = (opts, v, on) => {
    const s = el("select");
    for (const [k, label] of opts) {
      const o = el("option", { value: JSON.stringify(k), text: label });
      if (JSON.stringify(k) === JSON.stringify(v)) o.selected = true;
      s.append(o);
    }
    s.addEventListener("change", () => on(JSON.parse(s.value)));
    return s;
  };
  const checks = D.a.map((c) => {
    const i = el("input", { type: "checkbox" });
    i.checked = d.nums.includes(c.n);
    i.addEventListener("change", () => { d.nums = D.a.filter((x, k) => checks[k].checked).map((x) => x.n); });
    return i;
  });
  const all = (on) => { checks.forEach((i) => { i.checked = on; }); d.nums = on ? D.a.map((c) => c.n) : []; };
  const mins = el("input", { class: "num", type: "number", inputmode: "numeric", min: "1", max: "1440", value: String(d.minutes) });
  mins.addEventListener("input", () => { d.minutes = Math.max(1, Math.min(1440, parseInt(mins.value, 10) || 60)); });
  const jobs = JOBS.map(([j, label]) => {
    const i = el("input", { type: "checkbox" });
    i.checked = d.jobs !== "own" && d.jobs.includes(j);
    i.addEventListener("change", () => {
      d.jobs = JOBS.map(([x], k) => (jobs[k].checked ? x : "")).join("");
      own.checked = false;
    });
    return i;
  });
  const own = el("input", { type: "checkbox" });
  own.checked = d.jobs === "own";
  own.addEventListener("change", () => {
    d.jobs = own.checked ? "own" : JOBS.map(([x], k) => (jobs[k].checked ? x : "")).join("");
    if (own.checked) jobs.forEach((i) => { i.checked = false; });
  });
  const loop = el("input", { type: "checkbox" });
  loop.checked = !!d.loop;
  loop.addEventListener("change", () => { d.loop = loop.checked; });
  const start = el("button", { class: "big", text: "▶ ابدأ الدور" });
  start.addEventListener("click", () => {
    if (!d.nums.length) { (tg ? tg.showAlert.bind(tg) : alert)("اختار الحسابات الأول."); return; }
    const n = d.at_once || d.nums.length;
    run(turnCode(d), `أبدأ الدور على ${d.nums.length} حساب، ${n >= d.nums.length ? "كلهم مع بعض" : n + " مع بعض"}؟`);
  });
  app.append(...[
    el("h1", { text: "🔄 فتح بالدور" }),
    el("p", { class: "sub", text: t.on ? "الدور شغال دلوقتي" : "اختار وابدأ" }),
    el("hr"),
    t.st ? el("div", { class: "msg" }, el("div", { class: "msg-text", text: t.st })) : null,
    t.on ? cmdGrid([["⏭ اللي بعدهم", "x-tnext"], ["⏹ وقّف الدور", "x-tstop", "توقّف الدور؟ اللي مفتوحين بيفضلوا مفتوحين."],
                    ["📊 حالة الدور", "x-tstat"]]) : null,
    section("🏰", "الحسابات", `${d.nums.length} مختارين`, [
      cmdGridLocal([["✔ الكل", () => all(true)], ["✖ ولا واحد", () => all(false)]]),
      ...D.a.map((c, k) => row(`#${c.n} ${c.name}`, jobsText(c.s.jobs), el("label", { class: "sw" }, checks[k], el("span")))),
    ], true),
    section("⚙", "الاختيارات", "", [
      row("👥 مفتوحين مع بعض", null, sel([[0, "كلهم"], ...[1, 2, 3, 4, 5, 6, 8, 10].map((k) => [k, String(k)])], d.at_once, (v) => { d.at_once = v; })),
      row("⏭ اللي بعدهم", null, sel([["auto", "أول ما واحد يتقفل"], ["manual", "لما أقول"]], d.next, (v) => { d.next = v; })),
      row("⏹ يتقفل", null, sel([["done", "لما شغله يخلص"], ["time", "بعد وقت"], ["either", "يخلص أو الوقت (الأول)"], ["never", "مايتقفلش"]], d.close, (v) => { d.close = v; })),
      row("⏱ الوقت", "بالدقايق (مع «بعد وقت» أو «الأول»)", mins),
      row("🛠 كل حساب يشتغل تخصصه", "من صفحة كل قلعة", el("label", { class: "sw" }, own, el("span"))),
      el("div", { class: "grid" }, JOBS.map(([, label], k) => el("label", { class: "cmd" }, jobs[k], " " + label))),
      row("🔁 لما القايمة تخلص يبدأ من الأول", null, el("label", { class: "sw" }, loop, el("span"))),
    ], true),
    t.on ? null : start,
    el("p", { class: "note", text: "الشغل بيمشي بالترتيب: الإحصائيات ← النرد ← الفارس ← الحملات ← الإغارة. الإغارة مش بتخلص لوحدها، فمعاها اختار «بعد وقت». من غير شغل = فتح بس وبيفضل مفتوح." }),
  ].filter(Boolean));
}

// one labelled group of commands (codes to the bot) plus local buttons that open a section of this page
function cmdGroup(title, items, local) {
  const g = cmdGrid(items);
  (local || []).forEach(([label, fn]) => g.append(el("button", { class: "cmd soft", text: label, onclick: fn })));
  return el("div", { class: "cmdgroup" }, el("div", { class: "cmdhead", text: title }), g);
}

// opens the section whose title is «name» on this page and brings it into view
function openSec(name) {
  const sec = [...document.querySelectorAll(".sec")].find((s) => {
    const h = s.querySelector(".head .title");
    return (h ? h.textContent : s.textContent.slice(0, 60)).trim().startsWith(name);
  });
  if (!sec) return;
  sec.classList.add("open");
  sec.scrollIntoView({ behavior: "smooth", block: "start" });
  buzz();
}

function cmdGridLocal(items) {
  return el("div", { class: "grid" }, items.map(([label, fn]) => el("button", { class: "cmd", text: label, onclick: fn })));
}

// ---------------------------------------------------------------- «🎪 أحداث موسمية»: the dice and «شرف الفارس»
// (the user, 2026-12-13: events that come and go, each castle on its own and all of them at once)
const KNIGHT_CODE = { form: "o", alt: "a", levels: "l", diff: "r", energy: "g", boosts: "b" };   // remote/mini_app.py

function knightSum(c) {
  const f = val(c, "form"), l = val(c, "levels");
  return f == null ? "" : `تشكيلة ${f} · لحد ${l}`;
}

// all = the page for every account: each choice starts at «سيبه زي ما هو»
function knightRows(c, all) {
  const keep = all ? [[null, "— زي ما هو —"]] : [];
  const levels = [10, 20, 30, 40, 50];
  if (!all && !levels.includes(val(c, "levels"))) levels.unshift(val(c, "levels"));
  return [
    row("التشكيلة", null, choice(c, "form", [...keep, ...[1, 2, 3, 4, 5].map((k) => [k, `تشكيلة ${k}`])])),
    row("التبديل", "لما التشكيلة تتعب", choice(c, "alt", [...keep, [0, "من غير تبديل"], ...[1, 2, 3, 4, 5].map((k) => [k, `بدّل لتشكيلة ${k}`])])),
    row("لحد مستوى", null, choice(c, "levels", [...keep, ...levels.map((k) => [k, `لحد ${k}`])])),
    row("الصعوبة", null, choice(c, "diff", [...keep, [0, "أعلى صعوبة"], ...["I", "II", "III", "IV", "V"].map((w, i) => [i + 1, w])])),
    row("الطاقة", null, choice(c, "energy", [...keep, [1, "🧪 من الحقيبة"], [0, "⏳ يستنى الطاقة"]])),
    row("الشعاع والتوسعة", null, choice(c, "boosts", [...keep, [1, "✨ شغالين"], [0, "من غيرهم"]])),
  ];
}

function seasonBlank() {
  return { dice: null, form: null, alt: null, levels: null, diff: null, energy: null, boosts: null };
}

function season() {
  if (!cur || cur.n !== 0) openSeason();
  const c = cur;
  app.append(
    el("h1", { text: "🎪 أحداث موسمية" }),
    el("p", { class: "sub", text: "لكل الحسابات مرة واحدة" }),
    el("hr"),
    section("🎲", "النرد ومتجر لونا", "", [
      row("النرد اليومي ومتجر لونا", null, choice(c, "dice", [[null, "— زي ما هو —"],
                                                               [true, "شغال على الكل"], [false, "مقفول على الكل"]])),
      cmdGrid([["▶▶ ابدأ على كل النسخ المفتوحة", "x-yall", "تبدأ النرد على كل النسخ المفتوحة؟"],
               ["⏹ وقّف النرد للكل", "x-ystop"], ["🎲 حساب معيّن", "x-ylist"]]),
    ], true),
    section("🎴", "بطاقات الحظ (البينجو)", "لحد 110,000 دهب للقلعة", [
      el("p", { class: "note", text: "اختار القلعة: 5 مرات بـ 20,000 و 5 بـ 2,000 دهب، ويخدش كل البطاقات. الدولار عمره ما يضغط عليه." }),
      cmdGrid([...D.a.map((a) => [`🎴 ${a.n}. ${a.name}`, `x-lcs-${a.n}`, `#${a.n} ${a.name}: يصرف لحد 110,000 دهب (الناقص من الشنطة)؟`]),
               ["⏹ وقّف بطاقات الحظ", "x-lcoff"]]),
    ], false),
    section("🐪", "رعي الجمل", "الجمال لحد قدام الهدف، من غير دهب", [
      el("p", { class: "note", text: "1) القلاع (دوسة تضيف ودوسة تشيل)" }),
      cmdGrid([...D.a.map((a) => [`🏰 ${a.n}. ${a.name}`, `x-cmn-${a.n}`]), ["الكل / ولا واحدة", "x-cma"]]),
      el("p", { class: "note", text: "2) الهدف وكروت السرعة لكل مسيرة" }),
      cmdGrid([["🎯 جلفار", "x-cmtj"], ["🎯 الفسطاط", "x-cmtf"], ["🎯 القصر الملكي", "x-cmtp"],
               ["من غير كروت", "x-cmc-0"], ["3 كروت", "x-cmc-3"], ["6 كروت", "x-cmc-6"], ["12 كارت", "x-cmc-12"],
               ["🚚 انقلهم على الخط (آه / لأ)", "x-cmm"]]),
      el("p", { class: "note", text: "3) الجمال بتقف قبل الهدف بحوالي 20 خانة، وإنت اللي تدخّلها. النقل بنقل متقدم من الشنطة أو 43,200 شارة للقلعة." }),
      cmdGrid([["📋 اختياراتي", "x-cml"], ["▶ ابدأ", "x-cmg", "تبدأ رعي الجمل بالاختيارات اللي عملتها؟"], ["📍 وصلوا فين", "x-cms"], ["⏹ وقّف", "x-cmx"]]),
    ], false),
    section("🏇", "شرف الفارس", "", [...knightRows(c, true), cmdGrid([["🏇 ابدأ / وقّف لحساب", "x-klist"]])], true),
    el("p", { class: "note", text: "اللي تغيّره هنا بيتحط على كل الحسابات لما تدوس «طبّق»، واللي تسيبه زي ما هو كل حساب بيفضل على اختياره. وكل قلعة ليها نفس الاختيارات في صفحتها تحت «🎪 أحداث موسمية»." }),
  );
}

// ---------------------------------------------------------------- the receiver (raid + campaigns)
function xyInputs(x, y) {
  const mk = (v, ph) => {
    const i = el("input", { class: "num", type: "number", inputmode: "numeric", min: "1", max: "1199", placeholder: ph });
    if (v) i.value = v;
    return i;
  };
  return [mk(x, "X"), mk(y, "Y")];
}

function readXY(ix, iy) {                     // -> [x, y], [0, 0] (both empty) or null (wrong)
  if (ix.value === "" && iy.value === "") return [0, 0];
  const x = parseInt(ix.value, 10), y = parseInt(iy.value, 10);
  if (!(x >= 1 && x <= 1199 && y >= 1 && y <= 1199)) {
    (tg ? tg.showAlert.bind(tg) : alert)("الإحداثيات رقمين من 1 لـ 1199 (X و Y)، أو سيبهم فاضيين.");
    return null;
  }
  return [x, y];
}

// THE receiver: the castle that gets the wheat and wood of the raid and of the campaigns (after 10/10)
function receiverBox() {
  const rc = D.rc || { to: 0, x: 0, y: 0 };
  const pick = el("select", { class: "wide" });
  pick.append(el("option", { value: "0", text: "— اختار القلعة اللي تستلم —" }));
  for (const c of D.a) {
    const o = el("option", { value: String(c.n), text: `#${c.n} ${c.name}` });
    if (c.n === rc.to) o.selected = true;
    pick.append(o);
  }
  const [ix, iy] = xyInputs(rc.x, rc.y);
  const how = howPick(rc.st);
  const save = el("button", { class: "cmd", text: "💾 احفظ المستلم" });
  save.addEventListener("click", () => {
    const to = parseInt(pick.value, 10) || 0;
    const xy = readXY(ix, iy);
    if (!to || !xy) {
      if (!to) (tg ? tg.showAlert.bind(tg) : alert)("اختار القلعة اللي تستلم الأول.");
      return;
    }
    const name = (D.a.find((c) => c.n === to) || {}).name || "";
    const where = xy[0] ? `عند X:${xy[0]} Y:${xy[1]}` : "ومكانها يعرفه من نسختها";
    const st = how.value === "s";
    run((xy[0] ? `r-${to}-${xy[0]}-${xy[1]}` : `r-${to}`) + (st ? "-s" : "-m"),
        `المستلم للإغارة والحملات يبقى ${name} ${where}، و${st ? "النسخ تبعتلها من مكانها من غير نقل" : "النسخ تتنقل جنبها وتسلّم"}؟ (بيتحفظ بس، مفيش تسليم دلوقتي)`);
  });
  const now = rc.to ? `#${rc.to} ${(D.a.find((c) => c.n === rc.to) || {}).name || ""}` + (rc.x ? ` · X:${rc.x} Y:${rc.y}` : "")
                      + (rc.st ? " · من مكانها" : " · بتتنقل جنبها") : "مش متحدد";
  return section("🚚", "المستلم (الإغارة والحملات)", now, [
    pick,
    row("مكانها", "فاضي = يعرفه من نسختها لوحده", el("div", { class: "pwrow" }, ix, iy)),
    row("النسخ بتسلّمها إزاي", null, null), how,
    save,
  ], true);
}

function ownSum(c) {
  const o = c.own;
  if (!o) return "زي العام" + (c.how === "stay" ? " · من مكانه" : c.how === "move" ? " · ينقل جنبه" : "");
  if (!o.to) return `إحداثيات: X:${o.x} Y:${o.y}` + (o.mv ? " · ينقل جنبها" : " · من مكانه");
  const r = D.a.find((a) => a.n === o.to);
  return `خاص: #${o.to} ${r ? r.name : ""}` + (o.x ? ` · X:${o.x} Y:${o.y}` : "") + (o.st ? " · من مكانه" : " · ينقل جنبها");
}

// one castle's own receiver: another castle (it moves next to it, like the general one) or coordinates only
// (it sends from where it is, same kingdom, no move); «زي العام» = the general receiver
function ownBox(c) {
  const o = c.own || null;
  const pick = el("select", { class: "wide" });
  pick.append(el("option", { value: "-1", text: "زي العام (المستلم في «الإعدادات العامة»)" }));
  pick.append(el("option", { value: "0", text: "📍 إحداثيات — يبعت من مكانه من غير نقل" }));
  pick.append(el("option", { value: "-2", text: "📍 إحداثيات — ينقل جنبها ويسلّم" }));
  for (const a of D.a) {
    if (a.n === c.n) continue;
    pick.append(el("option", { value: String(a.n), text: `#${a.n} ${a.name}` }));
  }
  pick.value = o ? (o.to === 0 && o.mv ? "-2" : String(o.to)) : "-1";
  const [ix, iy] = xyInputs(o ? o.x : 0, o ? o.y : 0);
  // the user, 2026-12-14: every castle chooses — coordinates typed or the place found by the bot, the general receiver too
  const how = howPick(o && o.to ? o.st : c.how === "stay");
  const like = el("option", { value: "d", text: "↩ زي الإعداد العام" });
  how.prepend(like);
  if (!o && !c.how) how.value = "d";
  const howRow = el("div", {}, row("بيسلّم إزاي", null, null), how);
  const showHow = () => {
    const v = parseInt(pick.value, 10);
    howRow.style.display = v === 0 || v === -2 ? "none" : "";   // typed coordinates only: its own two lines
    like.hidden = v !== -1;
    if (v !== -1 && how.value === "d") how.value = "m";
  };
  pick.addEventListener("change", showHow);
  showHow();
  const save = el("button", { class: "cmd", text: "💾 احفظ" });
  save.addEventListener("click", () => {
    const to = parseInt(pick.value, 10);
    if (to === -1) {
      const w = how.value === "s" ? "-s" : how.value === "m" ? "-m" : "";
      run(`o-${c.n}-0-0${w}`, `${c.name} يسلّم للمستلم العام` + (w === "-s" ? " من مكانه من غير نقل؟" : w === "-m" ? " ويتنقل جنبه؟" : " زي الباقي؟"));
      return;
    }
    const xy = readXY(ix, iy);
    if (!xy) return;
    if (to === -2) {
      if (!xy[0]) { (tg ? tg.showAlert.bind(tg) : alert)("اكتب X و Y للقلعة اللي ينقل جنبها."); return; }
      run(`o-${c.n}-${xy[0]}-${xy[1]}-m`, `${c.name} ينقل جنب X:${xy[0]} Y:${xy[1]} ويسلّم؟ (النقل بنفس «خيارات النقل»)`);
      return;
    }
    if (to === 0) {
      if (!xy[0]) { (tg ? tg.showAlert.bind(tg) : alert)("اكتب X و Y للقلعة اللي يسلّمها."); return; }
      run(`o-${c.n}-${xy[0]}-${xy[1]}`, `${c.name} يسلّم على X:${xy[0]} Y:${xy[1]} من مكانه؟`);
      return;
    }
    const name = (D.a.find((a) => a.n === to) || {}).name || "";
    const st = how.value === "s";
    run((xy[0] ? `c-${c.n}-${to}-${xy[0]}-${xy[1]}` : `c-${c.n}-${to}`) + (st ? (xy[0] ? "-s" : "-0-0-s") : ""),
        `${c.name} يسلّم لـ ${name}` + (xy[0] ? ` عند X:${xy[0]} Y:${xy[1]}` : " (مكانها يعرفه من نسختها)")
        + (st ? " من مكانه من غير نقل" : " ويتنقل جنبها") + "؟");
  });
  return [
    row("مين يستلم من القلعة دي", "قلعة أو إحداثيات: تتنقل جنبها أو تبعت من مكانها (نفس المملكة)", null),
    pick,
    row("مكانها", "X و Y (فاضي مع قلعة = يعرفه من نسختها)", el("div", { class: "pwrow" }, ix, iy)),
    howRow,
    save,
  ];
}

// the user, 2026-12-14: «قلعة المستلم … ياما ينقل جنبها ياما يبعت مكانه» — for a castle of ours too
function howPick(stay) {
  const sel = el("select", { class: "wide" });
  sel.append(el("option", { value: "m", text: "🚚 تتنقل جنبها وتسلّم" }),
             el("option", { value: "s", text: "📍 تبعتلها من مكانها (من غير نقل)" }));
  sel.value = stay ? "s" : "m";
  return sel;
}

// ---------------------------------------------------------------- settings
function val(c, key) { return key in edits ? edits[key] : c.s[key]; }

function set(c, key, v, input) {
  if (JSON.stringify(v) === JSON.stringify(c.s[key])) delete edits[key]; else edits[key] = v;
  if (input) input.classList.toggle("changed", key in edits);
  saveButton();
}

function section(icon, title, sum, rows, open) {
  const s = el("div", { class: "sec" + (open ? " open" : "") });
  s.append(el("div", { class: "head", onclick: () => s.classList.toggle("open") },
    el("div", { class: "ic", text: icon }),
    el("div", {}, el("div", { class: "title", text: title }), el("div", { class: "sum", text: sum })),
    el("div", { class: "arrow", text: "⌄" })),
  el("div", { class: "body" }, rows));
  return s;
}

function row(label, hint, control) {
  return el("div", { class: "row" }, el("div", { class: "lbl" }, label, hint ? el("small", { text: hint }) : null), control);
}

function toggle(c, key) {
  const i = el("input", { type: "checkbox" });
  i.checked = !!val(c, key);
  i.classList.toggle("changed", key in edits);
  i.addEventListener("change", () => set(c, key, i.checked, i.parentElement));
  return el("label", { class: "sw" + (key in edits ? " changed" : "") }, i, el("span"));
}

function choice(c, key, options) {
  const s = el("select");
  for (const [v, label] of options) {
    const o = el("option", { value: JSON.stringify(v), text: label });
    if (JSON.stringify(val(c, key)) === JSON.stringify(v)) o.selected = true;
    s.append(o);
  }
  s.classList.toggle("changed", key in edits);
  s.addEventListener("change", () => set(c, key, JSON.parse(s.value), s));
  return s;
}

function millions(c, key, general) {
  const i = el("input", { class: "num", type: "number", inputmode: "numeric", min: "0", placeholder: `${general} (العام)` });
  if (val(c, key) != null) i.value = val(c, key);
  i.classList.toggle("changed", key in edits);
  i.addEventListener("input", () => set(c, key, i.value === "" ? null : Math.max(0, parseInt(i.value, 10) || 0), i));
  return i;
}

// the new password -> «/start p-<n>-<base64url>»; the bot keeps it encrypted and deletes that chat line at once
function passwordBox(c) {
  const i = el("input", { class: "pw", type: "password", autocomplete: "new-password", placeholder: "باسورد جديد" });
  const b = el("button", { class: "cmd", text: "🔐 احفظ الباسورد" });
  b.addEventListener("click", () => {
    const pw = i.value;
    i.value = "";
    if (!pw) return;
    if (!/^[\x21-\x7e]{1,40}$/.test(pw)) {
      (tg ? tg.showAlert.bind(tg) : alert)("الباسورد حروف إنجليزي وأرقام ورموز من غير مسافات، 40 بالكتير.");
      return;
    }
    const b64 = btoa(pw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    run(`p-${c.n}-${b64}`, `تحفظ الباسورد الجديد لـ ${c.name}؟ هيتبعت للبوت ويتمسح من الشات على طول.`);
  });
  return el("div", { class: "pwrow" }, i, b);
}

function settings(c) {
  const g = D.def;
  const kinds = [["", `زي العام (${D.kinds[g.shield] || ""})`], ...Object.entries(D.kinds)];
  const mutes = [[0, "مش مكتوم"], [1, "ساعة"], [3, "3 ساعات"], [-1, "لحد ما أقول"]];
  if (c.s.mute > 0 && ![1, 3].includes(c.s.mute)) mutes.splice(1, 0, [c.s.mute, `مكتوم لحد ${c.mute_till || ""}`]);
  const n = c.n;
  app.append(
    routinesBox(c),
    el("div", { class: "group", text: "الأساسية" }),
    section("📋", "بيانات الحساب", c.mail || "مفيش إيميل محفوظ", [
      row("الاسم", null, el("b", { text: c.name })),
      row("في المحاكي", null, el("b", { class: "ltr", text: c.inst || "مش مربوط بنسخة" })),
      row("الإيميل", "متغطّي: الإيميل كامل محفوظ متشفّر على الجهاز بس", el("b", { class: "ltr", text: c.mail || "—" })),
      row("الباسورد", "مش بيظهر أبدًا. اكتب الجديد بس لو غيّرته", null),
      passwordBox(c),
      cmdGrid([["✏ غيّر الاسم", `x-rn-${n}`], ["🔄 اقرا اسمها من اللعبة", `x-nm-${n}`],
               ["🗑 امسح الحساب", `x-del-${n}`, `تمسح حساب ${c.name} من البرنامج؟ (البوت هيسألك تاني)`],
               ["💥 امسح الحساب + نسخة BlueStacks", `x-dbs-${n}`,
                `تمسح حساب ${c.name} ونسخة BlueStacks بتاعته (${c.inst || ""}) نهائي؟ مالوش رجوع — والبوت هيسألك تاني.`]]),
    ]),
    // the user, 2026-12-14: «الأوامر» = the everyday ones; each seasonal event has its own under «🎪 الأحداث»
    section("▶", "الأوامر اليومية", c.open ? "النسخة مفتوحة" : "النسخة مقفولة", [
      el("button", { class: "big danger small", text: "⛔ وقّف النسخة دي (كل اللي شغال عليها)",
                     onclick: () => run(`x-so-${n}`, `توقّف كل اللي شغال على ${c.name}؟ (النسخة تفضل مفتوحة)`) }),
      // the user, 2026-12-14: «حاجات الاغارة لوحدها، حاجات الحملات لوحدها، التسليم لوحده»
      cmdGroup("📱 النسخة", [["▶ افتح", `x-op-${n}`], ["🔑 سجّل دخول", `x-lg-${n}`], ["⏹ اقفل", `x-cl-${n}`, `تقفل نسخة ${c.name}؟`], ["📌 تفضل مفتوحة / لأ", `x-sty-${n}`]]),
      cmdGroup("🌾 الإغارة", [["🌾 إغارة", `x-rd-${n}`], ["🔭 تجسس", `x-sc-${n}`], ["🎛 خيارات الإغارة", `x-ro-${n}`]]),
      cmdGroup("🚚 التسليم", [["🚚 سلّم دلوقتي", `x-dv-${n}`]],
               [["📍 مين المستلم", () => openSec("المستلم")]]),
      cmdGroup("⚔ الحملات", [["⚔ حملات", `x-cp-${n}`]], [["⚙ إعداد الحملات", () => openSec("الحملات")]]),
      // the user, 2026-12-15: «ده امر اساسي زيه زي الحملات والاغارة» — not under the seasonal events
      cmdGroup("🏕 التصفير", [["🏕 صفّر", `x-zr-${n}`, "تبعت التشكيلات اللي فيها جنود للمعسكر لحد ما تتصفّر؟"],
                             ["🔎 بص على التشكيلات بس", `x-zl-${n}`], ["⏹ وقّف التصفير", `x-zx-${n}`]]),
      cmdGroup("👣 اتبعني", [["👑 خليها الرئيسية (المفتوحة تتبعها)", `x-fls-${n}`,
                             "كل النسخ المفتوحة هتسيب اللي في إيديها وتنضم لحشود القلعة دي؟"],
                            ["↩ رجّعها مكانها بعد اتبعني", `x-flb-${n}`, "القلعة ترجع لمكانها القديم بنقل متقدم؟"], ["⏹ وقّف اتبعني", "x-flx"]]),
      cmdGroup("🛡 الحماية", [["🛡 حط درع", `x-sh-${n}`]], [["⏳ مدة الدرع", () => openSec("الدرع")]]),
      cmdGroup("🏗 المدينة", [["🏗 طابور المباني", `x-bd-${n}`], ["💸 صرف الموارد", `x-sp-${n}`]]),
      cmdGroup("🎥 سجّلني وأنا بلعب", [["⏺ ابدأ التسجيل", `x-rcs-${n}`], ["⏹ وقّف واحفظ", `x-rcx-${n}`]]),
      cmdGroup("⚡ أخف", [["⚡ إيه اللي هيتغير عشان تبقى أخف", `x-lt-${n}`],
                          ["✅ طبّق (والنسخة مقفولة)", `x-lta-${n}`, `تطبّق إعدادات أخف على ${c.name}؟ (القديم بيتحفظ ويرجع بـ /light ${n} undo)`]]),
      cmdGroup("🔎 متابعة", [["⏱ مؤقتاته", `x-tm-${n}`], ["⚙ كل إعداداته", `x-ac-${n}`],
                             ["🔍 الشاشة اتعرفت كـ إيه", `x-gc-${n}`]])], true),
    el("div", { class: "group", text: "الحساب" }),
    section("🛡", "الدرع", (D.kinds[c.s.shield] || "زي العام"), [
      row("مدة الدرع", "لما البوت يحط درع على القلعة دي", choice(c, "shield", kinds)),
    ]),
    el("div", { class: "group", text: "الإغارة والحملات" }),
    section("🌾", "الإغارة", `أقل قلعة ${fmt(either(val(c, "min"), g.min))} · يسلّم كل ${fmt(either(val(c, "every"), g.every))}`, [
      row("مين يضرب", null, choice(c, "free", [[null, `زي العام (${g.free ? "اللي من غير حلف" : "الكل"})`],
                                               [true, "اللي من غير حلف بس"], [false, "الكل"]])),
      row("أقل قلعة تستاهل", "بالمليون (فاضي = العام)", millions(c, "min", g.min)),
      row("يسلّم كل", "بالمليون", millions(c, "every", g.every)),
      row("يسيب في القلعة", "بالمليون", millions(c, "keep", g.keep)),
    ]),
    section("🚚", "المستلم", ownSum(c), ownBox(c)),
    section("⚔", "الحملات", val(c, "camp") ? "في الجولة اليومية" : "مش عليه", [
      row("الحملات اليومية عليه", "نفس مفتاح «روتيناتها» فوق", toggle(c, "camp")),
    ]),
    section("🔄", "تخصصه في «فتح بالدور»", jobsText(val(c, "jobs")), [jobsBox(c)]),
    el("div", { class: "group", text: "التنبيهات" }),
    section("🔔", "تنبيهاته على التليجرام", c.s.mute ? "مكتومة" : "شغالة", [
      row("اكتم", "الخطر (هجوم / تجسس) بيوصلك دايمًا", choice(c, "mute", mutes)),
    ]),
  );
}

// ---------------------------------------------------------------- «🎪 الأحداث»: each event, its choices and commands
function events(c) {
  const n = c.n;
  app.append(
    section("🎲", "النرد ومتجر لونا", val(c, "dice") ? "في الجولة اليومية" : "مش عليه", [
      row("النرد اليومي ومتجر لونا عليه", null, toggle(c, "dice")),
      cmdGrid([["▶ ابدأ النرد", `x-ys-${n}`], ["⏹ وقّف النرد", `x-yx-${n}`],
               ["🎓 جولة تجربة مجانية", `x-yf-${n}`], ["🎲 قايمة النرد", `x-yt-${n}`]]),
    ], true),
    section("🎴", "بطاقات الحظ (البينجو)", "لحد 110,000 دهب", [
      cmdGrid([["▶ ابدأ البطاقات", `x-lcs-${n}`, "يصرف لحد 110,000 دهب على القلعة دي (الناقص من الشنطة)؟"], ["⏹ وقّف البطاقات", `x-lcx-${n}`]]),
    ], false),
    section("🏇", "شرف الفارس", knightSum(c), [
      ...knightRows(c, false),
      cmdGrid([["▶ ابدأ الفارس", `x-ks-${n}`], ["⏹ وقّف الفارس", `x-kx-${n}`], ["🏇 قايمة الفارس", `x-kn-${n}`]]),
    ], true),
    el("p", { class: "note", text: "الاختيارات بتتحفظ بزرار «💾 حفظ». والأحداث للكل مرة واحدة في الرئيسية ← 🎪 أحداث موسمية." }),
  );
}

// ---------------------------------------------------------------- stats
function stats(c) {
  const st = c.st || {};
  const block = (title, items, empty) => el("div", { class: "sec open" },
    el("div", { class: "head" }, el("div", { class: "title", text: title })),
    el("div", { class: "body" }, items.length ? items : el("div", { class: "stat", text: empty || "مفيش لسه" })));
  const res = c.res || [];
  // the user, 2026-12-13: the reading button belongs here, with the numbers it fills
  app.append(cmdGrid([["💰 اقرا الموارد والحقيبة دلوقتي", `x-st-${c.n}`]]),
    block("💰 الموارد والحقيبة", res.map(([what, value, at]) =>
    el("div", { class: "stat res" }, el("div", { class: "top" }, el("span", { text: what }), el("small", { text: at || "" })),
      el("b", {}, el("bdi", { text: value })))),
    "لسه ما اتقراش — دوس «💰 اقرا الموارد والحقيبة دلوقتي» فوق (النسخة لازم تكون مفتوحة)."));
  if (D.slim) {                // too many castles for one link: the bot left the numbers out (remote/mini_app.py)
    app.append(el("p", { class: "note", text: "الحسابات كتير على اللينك، فالأرقام مش هنا. ابعت /tasks أو «📦 المحصّل» في البوت." }));
    return;
  }
  app.append(
    block("📦 المحصّل (آخر 24 ساعة)", (st.gains || []).map(([what, wood, wheat]) =>
      el("div", { class: "stat" }, el("span", { text: what }),
        el("b", {}, el("bdi", { text: `🪵 خشب ${wood}` }), " · ", el("bdi", { text: `🌾 قمح ${wheat}` }))))),
    block("📈 المهام (آخر 24 ساعة)", (st.tasks || []).map(([what, ran, stopped]) =>
      el("div", { class: "stat" }, el("span", { text: what }), el("b", { text: `${ran} مرة${stopped ? ` · وقف ${stopped}` : ""}` })))),
    block("⏱ التايمرات", (st.timers || []).map(([what, when, at]) =>
      el("div", { class: "stat" }, el("span", { text: what }),
        at ? el("b", {}, String(when).split(" (")[0], " · ", cd(at, "بعد ")) : el("b", { text: when })))),
    el("p", { class: "note", text: `دي أرقام لحظة ما فتحت الصفحة (${D.at || ""}).` }),
  );
}

// ---------------------------------------------------------------- Telegram buttons
function goBack() {
  if (page === "castle" || page === "season") edits = {};
  page = back.pop() || "home";
  forward = false;
  draw();
}

function backButton() {
  if (!tg) return;
  if (page === "home") tg.BackButton.hide(); else tg.BackButton.show();
}

function saveButton() {
  const n = Object.keys(edits).length;
  const show = (page === "castle" || page === "season") && n > 0;
  const text = page === "season" ? `💾 طبّق على كل الحسابات (${n})` : `💾 حفظ (${n})`;
  if (tg) {
    tg.MainButton.setText(text);
    if (show) tg.MainButton.show(); else tg.MainButton.hide();
  } else {
    saveBtn.textContent = text;
    saveBtn.hidden = !show;
  }
}

// The same code as remote/mini_app.py to_start: «s<n>-<key><value>...» (letters, digits, «-»; 64 at most)
function toStart(n, ch) {
  const parts = ["s" + n];
  const shield = { "": "n", "8h": "a", "24h": "b", "3d": "c" };
  const mute = { "0": "0", "1": "1", "3": "3", "-1": "f" };
  const num = { min: "i", every: "e", keep: "k" };
  for (const [k, v] of Object.entries(ch)) {
    if (k === "phone" || k === "dice" || k === "camp") parts.push(k[0] + (v ? "1" : "0"));
    else if (k === "shield") parts.push("h" + shield[v]);
    else if (k === "free") parts.push("f" + (v == null ? "n" : (v ? "1" : "0")));
    else if (k in num) parts.push(num[k] + (v == null ? "n" : String(v)));
    else if (k === "mute") parts.push("m" + mute[String(v)]);
    else if (k in KNIGHT_CODE) parts.push(KNIGHT_CODE[k] + String(v));
    else if (k === "jobs") parts.push("j" + (v || "n"));
  }
  return parts.join("-");
}

const KEY_NAMES = { phone: "نسخة تليفون", shield: "مدة الدرع", free: "إغارة بدون حلف", min: "أقل حمولة", every: "كل كام دقيقة",
                    keep: "الاحتياطي", mute: "كتم التنبيهات", dice: "النرد اليومي", camp: "الحملات اليومية", jobs: "التخصص",
                    form: "التشكيلة", alt: "التبديل", levels: "لحد مستوى", diff: "الصعوبة", energy: "الطاقة", boosts: "المعززات" };
function showVal(v) { return v === true ? "شغال" : v === false ? "مقفول" : v == null || v === "" ? "زي العام" : String(v); }
function save() {
  const lines = Object.entries(edits).map(([k, v]) =>
    `• ${KEY_NAMES[k] || k}: ${k === "shield" && D.kinds && D.kinds[v] ? D.kinds[v] : showVal(v)}`);
  const who = cur.n === 0 ? "كل الحسابات" : cur.name;
  confirmAsk(`هيتحفظ على ${who}:\n${lines.join("\n")}`).then((ok) => { if (ok) saveNow(); });
}
function saveNow() {
  const out = JSON.stringify({ v: 1, n: cur.n, ch: edits });
  const code = toStart(cur.n, edits);
  if (relayOn() && code.length <= 64) {  // saved in place: the page stays, the castle shows the new values
    const saved = { ...edits };
    const who = cur;
    return talk("/start " + code, tg && D.bot ? code : null, (texts) => {
      if (texts.some((t) => t.startsWith("⚠"))) return;
      for (const c of (who.n === 0 ? D.a : [who])) Object.assign(c.s, saved);
      edits = {};
      draw();
      if (who.n !== 0 && D.a.length > 1) applyOthers(who, saved);
    });
  }
  if (!tg) {
    alert("(تجربة على الكمبيوتر) ده اللي هيتبعت للبوت:\n" + out + "\n" + code);
    return;
  }
  if (!tg.initData) {                    // opened from the keyboard button: Telegram hands it to the bot
    tg.sendData(out);
    return;
  }
  // opened from «CMD» without the relay: sendData is not allowed there, so the chat gets «/start <code>»
  if (code.length > 64 || !D.bot) {
    tg.showAlert(code.length > 64 ? "التعديلات كتير مرة واحدة — احفظ نصهم الأول." : "مش عارف اسم البوت.");
    return;
  }
  tg.openTelegramLink("https://t.me/" + D.bot + "?start=" + code);
  setTimeout(() => tg.close(), 400);
}

// «طبّق على قلاع تانية» (the redesign 2026-12-20): the same changes, sent castle by castle the same way as one save
function applyOthers(from, saved) {
  const body = document.getElementById("sheet");
  if (!body) return;
  const picks = [];
  const box = el("div", { class: "others" },
    el("div", { class: "msg-text", text: "📋 تطبّق نفس التغييرات على قلاع تانية؟" }),
    ...D.a.filter((c) => c.n !== from.n).map((c) => {
      const i = el("input", { type: "checkbox" });
      picks.push([i, c]);
      return el("label", { class: "pick" }, i, ` #${c.n} ${c.name}`);
    }),
    el("button", { class: "cmd wide", text: "✅ طبّق على اللي اخترتهم", onclick: () => {
      const to = picks.filter(([i]) => i.checked).map(([, c]) => c);
      if (!to.length) return toast("اختار قلعة الأول");
      const next = (k) => {
        if (k >= to.length) return toast(`✔ اتطبّق على ${to.length} قلعة`);
        talk("/start " + toStart(to[k].n, saved), null, (texts) => {
          if (!texts.some((t) => t.startsWith("⚠"))) Object.assign(to[k].s, saved);
          next(k + 1);
        });
      };
      next(0);
    } }));
  body.append(box);
}

// ---------------------------------------------------------------- start
if (tg) {
  tg.ready();
  tg.expand();
  tg.BackButton.onClick(goBack);
  tg.MainButton.onClick(save);
}
saveBtn.addEventListener("click", save);
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.installPrompt = e; });
document.body.prepend(bar);
document.body.append(nav);
applyUI();
liveTimer();
setInterval(() => {                                     // «مباشر»: lit while the encrypted line is open
  const dot = bar.querySelector(".live");
  if (dot) dot.classList.toggle("on", !!(RL.src && RL.src.readyState === 1));
}, 3000);
(() => {                                               // «اسحب لتحت عشان تحدّث»
  let y0 = null;
  const pull = el("div", { class: "pull", text: "↓ اسحب عشان تحدّث" });
  document.body.append(pull);
  addEventListener("touchstart", (e) => { y0 = window.scrollY <= 0 && !document.getElementById("sheet") && !(e.target.closest && e.target.closest("#scene")) ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (y0 == null || !D || !relayOn()) return;
    const dy = e.touches[0].clientY - y0;
    pull.classList.toggle("show", dy > 30);
    pull.textContent = dy > 90 ? "↻ سيب عشان تحدّث" : "↓ اسحب عشان تحدّث";
  }, { passive: true });
  addEventListener("touchend", (e) => {
    const dy = y0 == null ? 0 : e.changedTouches[0].clientY - y0;
    pull.classList.remove("show");
    if (y0 != null && dy > 90 && D && relayOn()) refresh(false);
    y0 = null;
  });
})();
if (!tg && navigator.serviceWorker) navigator.serviceWorker.register("sw.js").catch(() => {});
// the address the worker kept from the app's «🔄 اشتغل من جديد» push (newer than the page's own when no fresh link came)
async function pushedAddr() {
  try {
    const r = await (await caches.open("psy-addr")).match("./addr");
    return r ? await r.json() : null;
  } catch (x) { return null; }
}
Promise.all([readHash(), window.caches ? pushedAddr() : null]).then(([d, pa]) => {
  const old = kept();
  D = d || old;
  if (!d && D && D.rl && pa && pa.u) D.rl = Object.assign({}, D.rl, { u: pa.u });
  if (d && d.rl && old && old.rl) D.rl = mergeRl(old.rl, d.rl);   // the app's alerts know the old one; the new address
  if (D) {
    keep();
    if (UI.start !== "home" && ROOTS.some((r) => r[0] === UI.start)) {
      if (UI.start === "season") openSeason();
      page = UI.start;
    }
    const want = new URLSearchParams(location.search).get("go");     // a long press on the icon (manifest shortcuts)
    if (want && ROOTS.some((r) => r[0] === want)) { if (want === "season") openSeason(); page = want; }
    draw();
    if (want === "stop") setTimeout(() => run("x-stop", "توقّف كل حاجة شغالة دلوقتي؟"), 300);
    if (relayOn()) {
      if (!d) refresh(true);                         // the phone app: the castles as they are now
      else rlPack({ t: Date.now(), q: b64u(crypto.getRandomValues(new Uint8Array(9))), x: "/pagehello" })
        .then((body) => { rlListen(); return fetch(`${relayBase()}/${D.rl.ti}`, { method: "POST", body }); })
        .then(() => { if (!D.a.some((c) => c.lv)) return refresh(true); getLooks(); }).catch(() => {});   // the visits are not in the link
    }
  } else if (location.hash.includes("z=")) {
    app.replaceChildren(el("p", { class: "empty", text: "التليجرام ده قديم ومش قادر يفتح البيانات — حدّث التليجرام." }));
  } else if (!tg) {
    app.replaceChildren(el("p", { class: "empty", text: "افتحه أول مرة من البوت: «🏰 القلاع» ← «📲 ثبّته كتطبيق على الموبايل»." }));
  }
});
