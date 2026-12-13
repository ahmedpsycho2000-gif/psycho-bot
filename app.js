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
let tab = "set";         // set | stats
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
function go(to) { back.push(page); page = to; draw(); }

function draw() {
  app.replaceChildren();
  ({ home, list, castle, msgs, all: allCmds, reports, general, season, turns })[page]();
  window.scrollTo(0, 0);
  backButton();
  saveButton();
}

function home() {
  app.append(
    el("h1", { text: "P. S. Y. C. H. O BOT" }),
    el("p", { class: "sub", text: `${D.a.length} قلعة · آخر تحديث ${D.at || ""}` }),
    el("hr"),
    el("button", { class: "big", text: "🏰 تعديل قلعة", onclick: () => go("list") }),
    el("button", { class: "big", text: "📨 الرسايل", onclick: () => { only = 0; go("msgs"); } }),
    el("button", { class: "big soft", text: "⚔ أوامر لكل القلاع", onclick: () => go("all") }),
    el("button", { class: "big soft", text: "📊 الحالة والتقارير", onclick: () => go("reports") }),
    el("button", { class: "big soft", text: "🎪 أحداث موسمية (لكل الحسابات)", onclick: () => {
      cur = { n: 0, name: "كل الحسابات", s: seasonBlank() }; edits = {}; go("season"); } }),
    el("button", { class: "big soft", text: "⚙ الإعدادات العامة", onclick: () => go("general") }),
    el("button", { class: "big danger", text: "⛔ وقف الكل", onclick: () => run("x-stop", "توقّف كل حاجة شغالة دلوقتي؟") }),
    el("p", { class: "note", text: "كل أمر بيتبعت للبوت في الشات وهو بيرد عليك هناك." }),
  );
}

function list() {
  app.append(el("h1", { text: "اختر قلعة" }), el("hr"));
  for (const c of D.a) {
    app.append(el("div", { class: "castle", onclick: () => { cur = c; tab = "set"; edits = {}; go("castle"); } },
      el("div", { class: "icon", text: "🏰" }),
      el("div", {},
        el("div", { class: "name", text: c.name }),
        el("div", { class: "meta", text: `#${c.n}${c.phone ? " · 📱 نسخة تليفون" : ""}` })),
      el("div", { class: "side" },
        el("div", {}, c.open ? "مفتوحة" : "مقفولة", el("span", { class: "dot" + (c.open ? " on" : "") })),
        el("div", { text: c.left || "" }))));
  }
}

function castle() {
  const c = cur;
  app.append(
    el("h1", { text: c.name }),
    el("p", { class: "sub", text: `#${c.n}` }),
    el("hr"),
    // right to left: the first is on the right (the user, 2026-12-13: settings right, stats left)
    el("div", { class: "tabs" },
      el("button", { class: tab === "set" ? "on" : "", text: "الإعدادات", onclick: () => { tab = "set"; draw(); } }),
      el("button", { class: tab === "stats" ? "on" : "", text: "الإحصائيات", onclick: () => { tab = "stats"; draw(); } })),
    el("button", { class: "big soft small", text: "📨 رسايل القلعة دي", onclick: () => { only = c.n; go("msgs"); } }),
  );
  if (tab === "set") settings(c); else stats(c);
}

// ---------------------------------------------------------------- messages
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
  app.append(el("h1", { text: "📨 الرسايل" }), el("hr"), pick);
  const rows = (D.m || []).filter(([n]) => !only || n === only).slice().reverse();     // newest on top
  if (!rows.length) app.append(el("p", { class: "note", text: "مفيش رسايل في آخر 24 ساعة." }));
  for (const [n, at, text] of rows) {
    app.append(el("div", { class: "msg" },
      el("div", { class: "msg-head" }, el("span", { text: n ? `#${n} ${names[n] || ""}` : "البرنامج" }), el("span", { text: at })),
      el("div", { class: "msg-text", text })));
  }
  app.append(el("p", { class: "note", text: `دي رسايل لحظة ما فتحت الصفحة (${D.at || ""}). آخر الرسايل كاملة في الشات.` }));
}

// ---------------------------------------------------------------- commands
// a button = t.me/<bot>?start=<code>: the chat gets «/start <code>» and the bot does the same as its own button
function run(code, ask) {
  const send = () => {
    if (!tg) { alert("(تجربة على الكمبيوتر) هيتبعت للبوت: /start " + code); return; }
    if (!D.bot) { tg.showAlert("مش عارف اسم البوت."); return; }
    tg.openTelegramLink("https://t.me/" + D.bot + "?start=" + code);
    setTimeout(() => tg.close(), 400);
  };
  if (!ask) return send();
  if (tg) tg.showConfirm(ask, ok => { if (ok) send(); });
  else if (confirm(ask)) send();
}

function cmdGrid(items) {
  return el("div", { class: "grid" }, items.map(([label, code, ask]) =>
    el("button", { class: "cmd", text: label, onclick: () => run(code, ask) })));
}

function allCmds() {
  app.append(el("h1", { text: "⚔ أوامر لكل القلاع" }), el("hr"),
    el("button", { class: "big", text: "🔄 فتح بالدور (حسابات تختارها وعدد مع بعض)", onclick: () => go("turns") }),
    cmdGrid([["▶▶ افتح الكل بالتدريج", "x-oa"], ["⏹⏹ اقفل كل النسخ", "x-ca", "تقفل كل النسخ المفتوحة؟"],
             ["⚔ حملات على كل النسخ", "x-camp"], ["🎯 ضرب قلعة بالإحداثيات", "x-att"],
             ["⏰ مواعيد الحملات", "x-cday"], ["📱 الحسابات المحجوزة", "x-held"],
             ["➕ نسخة جديدة + حساب", "x-new"], ["🔁 خيارات النقل", "x-mv"],
             ["📱 نسخ التليفون", "x-phl"], ["🎓 علّم البوت صورة", "x-teach"], ["📚 اللي اتعلّم", "x-tgt"]]),
    el("p", { class: "note", text: "أوامر قلعة واحدة جوّه القلعة نفسها: 🏰 تعديل قلعة ← القلعة ← الإعدادات ← الأوامر." }));
}

function reports() {
  app.append(el("h1", { text: "📊 الحالة والتقارير" }), el("hr"),
    cmdGrid([["📊 الحالة", "x-stat"], ["📋 تقرير اليوم", "x-rep"], ["💰 كل الحسابات المفتوحة", "x-stall"],
             ["📦 المحصّل", "x-gain"], ["⏱ الجدول والتايمرات", "x-tmr"], ["📈 المهام (24 س)", "x-task"],
             ["⚠ الأخطاء", "x-err"], ["🔖 النسخة", "x-ver"], ["💾 نسخة احتياطية", "x-bak"]]));
}

function general() {
  app.append(el("h1", { text: "⚙ الإعدادات العامة" }), el("hr"));
  const box = el("div", { class: "sec open" }, el("div", { class: "body" }));
  (D.tg || []).forEach(([word, label, on], i) => {
    const sw = el("input", { type: "checkbox" });
    sw.checked = !!on;
    sw.addEventListener("change", () => {
      const want = sw.checked;
      sw.checked = !want;                                  // stays as it is until the bot says so
      run(`x-t${i}-${want ? 1 : 0}`, `${want ? "تشغّل" : "تقفل"}: ${label}؟`);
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

// ---------------------------------------------------------------- «🔄 فتح بالدور» (accounts/turns.py)
const JOBS = [["s", "💰 الإحصائيات"], ["d", "🎲 النرد"], ["k", "🏇 الفارس"], ["c", "⚔ الحملات"], ["r", "🌾 الإغارة"]];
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
  const c = cur;
  app.append(
    el("h1", { text: "🎪 أحداث موسمية" }),
    el("p", { class: "sub", text: "لكل الحسابات مرة واحدة" }),
    el("hr"),
    section("🎲", "النرد ومتجر لونا", "", [
      row("النرد اليومي ومتجر لونا", null, choice(c, "dice", [[null, "— زي ما هو —"],
                                                               [true, "شغال على الكل"], [false, "مقفول على الكل"]])),
      cmdGrid([["▶▶ ابدأ على كل النسخ المفتوحة", "x-yall", "تبدأ النرد على كل النسخ المفتوحة؟"],
               ["⏹ وقّف النرد للكل", "x-ystop"]]),
    ], true),
    section("🏇", "شرف الفارس", "", knightRows(c, true), true),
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
    run(xy[0] ? `r-${to}-${xy[0]}-${xy[1]}` : `r-${to}`, `المستلم للإغارة والحملات يبقى ${name} ${where}؟ (بيتحفظ بس، مفيش تسليم دلوقتي)`);
  });
  const now = rc.to ? `#${rc.to} ${(D.a.find((c) => c.n === rc.to) || {}).name || ""}` + (rc.x ? ` · X:${rc.x} Y:${rc.y}` : "") : "مش متحدد";
  return section("🚚", "المستلم (الإغارة والحملات)", now, [
    pick,
    row("مكانها", "فاضي = يعرفه من نسختها لوحده", el("div", { class: "pwrow" }, ix, iy)),
    save,
  ], true);
}

function ownSum(c) {
  const o = c.own;
  if (!o) return "زي العام";
  if (!o.to) return `إحداثيات: X:${o.x} Y:${o.y}`;
  const r = D.a.find((a) => a.n === o.to);
  return `خاص: #${o.to} ${r ? r.name : ""}` + (o.x ? ` · X:${o.x} Y:${o.y}` : "");
}

// one castle's own receiver: another castle (it moves next to it, like the general one) or coordinates only
// (it sends from where it is, same kingdom, no move); «زي العام» = the general receiver
function ownBox(c) {
  const o = c.own || null;
  const pick = el("select", { class: "wide" });
  pick.append(el("option", { value: "-1", text: "زي العام (المستلم في «الإعدادات العامة»)" }));
  pick.append(el("option", { value: "0", text: "📍 إحداثيات بس (يبعت من مكانه من غير نقل)" }));
  for (const a of D.a) {
    if (a.n === c.n) continue;
    pick.append(el("option", { value: String(a.n), text: `#${a.n} ${a.name}` }));
  }
  pick.value = o ? String(o.to) : "-1";
  const [ix, iy] = xyInputs(o ? o.x : 0, o ? o.y : 0);
  const save = el("button", { class: "cmd", text: "💾 احفظ" });
  save.addEventListener("click", () => {
    const to = parseInt(pick.value, 10);
    if (to < 0) { run(`o-${c.n}-0-0`, `${c.name} يسلّم للمستلم العام زي الباقي؟`); return; }
    const xy = readXY(ix, iy);
    if (!xy) return;
    if (to === 0) {
      if (!xy[0]) { (tg ? tg.showAlert.bind(tg) : alert)("اكتب X و Y للقلعة اللي يسلّمها."); return; }
      run(`o-${c.n}-${xy[0]}-${xy[1]}`, `${c.name} يسلّم على X:${xy[0]} Y:${xy[1]} من مكانه؟`);
      return;
    }
    const name = (D.a.find((a) => a.n === to) || {}).name || "";
    run(xy[0] ? `c-${c.n}-${to}-${xy[0]}-${xy[1]}` : `c-${c.n}-${to}`,
        `${c.name} يسلّم لـ ${name}` + (xy[0] ? ` عند X:${xy[0]} Y:${xy[1]}` : " (مكانها يعرفه من نسختها)") + "؟");
  });
  return [
    row("مين يستلم من القلعة دي", "قلعة: بتتنقل جنبها وتسلّم. إحداثيات بس: بتبعت من مكانها في نفس المملكة", null),
    pick,
    row("مكانها", "X و Y (فاضي مع قلعة = يعرفه من نسختها)", el("div", { class: "pwrow" }, ix, iy)),
    save,
  ];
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
    el("div", { class: "group", text: "الأساسية" }),
    section("📋", "بيانات الحساب", c.mail || "مفيش إيميل محفوظ", [
      row("الاسم", null, el("b", { text: c.name })),
      row("في المحاكي", null, el("b", { class: "ltr", text: c.inst || "مش مربوط بنسخة" })),
      row("الإيميل", "متغطّي: الإيميل كامل محفوظ متشفّر على الجهاز بس", el("b", { class: "ltr", text: c.mail || "—" })),
      row("الباسورد", "مش بيظهر أبدًا. اكتب الجديد بس لو غيّرته", null),
      passwordBox(c),
    ]),
    section("▶", "الأوامر", c.open ? "النسخة مفتوحة" : "النسخة مقفولة", [cmdGrid([
      ["▶ افتح", `x-op-${n}`], ["🔑 سجّل دخول", `x-lg-${n}`], ["⏹ اقفل", `x-cl-${n}`, `تقفل نسخة ${c.name}؟`],
      ["🌾 إغارة", `x-rd-${n}`], ["🔭 تجسس", `x-sc-${n}`], ["🚚 سلّم", `x-dv-${n}`],
      ["⚔ حملات", `x-cp-${n}`], ["🏇 الفارس", `x-kn-${n}`], ["🎲 النرد", `x-yt-${n}`],
      ["🛡 حط درع", `x-sh-${n}`], ["⏱ مؤقتاته", `x-tm-${n}`],
      ["🎛 خيارات الإغارة", `x-ro-${n}`], ["⚙ كل إعداداته", `x-ac-${n}`],
      ["🏗 طابور المباني", `x-bd-${n}`], ["💸 صرف الموارد", `x-sp-${n}`],
      ["🔍 الشاشة اتعرفت كـ إيه", `x-gc-${n}`], ["✏ غيّر الاسم", `x-rn-${n}`],
      ["🗑 امسح الحساب", `x-del-${n}`, `تمسح حساب ${c.name} من البرنامج؟ (البوت هيسألك تاني في الشات)`],
      ["💥 امسح الحساب + نسخة BlueStacks", `x-dbs-${n}`,
       `تمسح حساب ${c.name} ونسخة BlueStacks بتاعته (${c.inst || ""}) نهائي؟ مالوش رجوع — والبوت هيسألك تاني في الشات.`],
    ])], true),
    el("div", { class: "group", text: "الحساب" }),
    section("📱", "نسخة تليفون", c.phone ? "نسخة تليفون" : "عادي", [
      row("نسخة تليفون", "البوت مايعملش فيها حاجة لوحده", toggle(c, "phone")),
    ]),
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
      row("الحملات اليومية عليه", null, toggle(c, "camp")),
    ]),
    section("🔄", "تخصصه في «فتح بالدور»", jobsText(val(c, "jobs")), [jobsBox(c)]),
    el("div", { class: "group", text: "🎪 أحداث موسمية" }),
    section("🎲", "النرد ومتجر لونا", val(c, "dice") ? "في الجولة اليومية" : "مش عليه", [
      row("النرد اليومي ومتجر لونا عليه", null, toggle(c, "dice")),
      cmdGrid([["▶ ابدأ النرد", `x-ys-${n}`], ["⏹ وقّف النرد", `x-yx-${n}`]]),
    ]),
    section("🏇", "شرف الفارس", knightSum(c), [
      ...knightRows(c, false),
      cmdGrid([["▶ ابدأ الفارس", `x-ks-${n}`], ["⏹ وقّف الفارس", `x-kx-${n}`]]),
    ]),
    el("div", { class: "group", text: "التنبيهات" }),
    section("🔔", "تنبيهاته على التليجرام", c.s.mute ? "مكتومة" : "شغالة", [
      row("اكتم", "الخطر (هجوم / تجسس) بيوصلك دايمًا", choice(c, "mute", mutes)),
    ]),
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
    block("⏱ التايمرات", (st.timers || []).map(([what, when]) =>
      el("div", { class: "stat" }, el("span", { text: what }), el("b", { text: when })))),
    el("p", { class: "note", text: `دي أرقام لحظة ما فتحت الصفحة (${D.at || ""}).` }),
  );
}

// ---------------------------------------------------------------- Telegram buttons
function goBack() {
  if (page === "castle" || page === "season") edits = {};
  page = back.pop() || "home";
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

function save() {
  const out = JSON.stringify({ v: 1, n: cur.n, ch: edits });
  if (!tg) {
    alert("(تجربة على الكمبيوتر) ده اللي هيتبعت للبوت:\n" + out + "\n" + toStart(cur.n, edits));
    return;
  }
  if (!tg.initData) {                    // opened from the keyboard button: Telegram hands it to the bot
    tg.sendData(out);
    return;
  }
  // opened from «CMD»: sendData is not allowed there, so the chat gets «/start <code>» (remote/mini_app.py)
  const code = toStart(cur.n, edits);
  if (code.length > 64 || !D.bot) {
    tg.showAlert(code.length > 64 ? "التعديلات كتير مرة واحدة — احفظ نصهم الأول." : "مش عارف اسم البوت.");
    return;
  }
  tg.openTelegramLink("https://t.me/" + D.bot + "?start=" + code);
  setTimeout(() => tg.close(), 400);
}

// ---------------------------------------------------------------- start
if (tg) {
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor("#0a0a0a"); tg.setBackgroundColor("#0a0a0a"); } catch (e) { /* old Telegram */ }
  tg.BackButton.onClick(goBack);
  tg.MainButton.onClick(save);
}
saveBtn.addEventListener("click", save);
readHash().then(d => {
  D = d;
  if (D) draw();
  else if (location.hash.includes("z=")) {
    app.replaceChildren(el("p", { class: "empty", text: "التليجرام ده قديم ومش قادر يفتح البيانات — حدّث التليجرام." }));
  }
});
