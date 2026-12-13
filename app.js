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
let page = "home";       // home | list | castle | msgs | all | reports | general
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
  ({ home, list, castle, msgs, all: allCmds, reports, general })[page]();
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
    cmdGrid([["▶▶ افتح الكل بالتدريج", "x-oa"], ["⏹⏹ اقفل كل النسخ", "x-ca", "تقفل كل النسخ المفتوحة؟"],
             ["⚔ حملات على كل النسخ", "x-camp"], ["🎯 ضرب قلعة بالإحداثيات", "x-att"],
             ["⏰ مواعيد الحملات", "x-cday"], ["📱 الحسابات المحجوزة", "x-held"]]),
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
  app.append(box, cmdGrid([["⚙ كل الإعدادات في الشات", "x-set"]]),
    el("p", { class: "note", text: "كل مفتاح بيتبعت للبوت لوحده، والبوت بيرد بالإعدادات بعد التغيير." }));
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
      ["🛡 حط درع", `x-sh-${n}`], ["⏱ مؤقتاته", `x-tm-${n}`], ["💰 اقرا الموارد والحقيبة", `x-st-${n}`],
      ["🎛 خيارات الإغارة", `x-ro-${n}`], ["⚙ كل إعداداته", `x-ac-${n}`],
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
    section("⚔", "الحملات", val(c, "camp") ? "في الجولة اليومية" : "مش عليه", [
      row("الحملات اليومية عليه", null, toggle(c, "camp")),
    ]),
    el("div", { class: "group", text: "الأحداث" }),
    section("🎲", "النرد ومتجر لونا", val(c, "dice") ? "في الجولة اليومية" : "مش عليه", [
      row("النرد اليومي ومتجر لونا عليه", null, toggle(c, "dice")),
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
  app.append(block("💰 الموارد والدهب", res.map(([what, value, at]) =>
    el("div", { class: "stat" }, el("span", { text: what }), el("b", {}, el("bdi", { text: value }), at ? ` · ${at}` : ""))),
    "لسه ما اتقراش — دوس «💰 اقرا الموارد والحقيبة» في الأوامر (النسخة لازم تكون مفتوحة)."));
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
  if (page === "castle") edits = {};
  page = back.pop() || "home";
  draw();
}

function backButton() {
  if (!tg) return;
  if (page === "home") tg.BackButton.hide(); else tg.BackButton.show();
}

function saveButton() {
  const n = Object.keys(edits).length;
  const show = page === "castle" && n > 0;
  const text = `💾 حفظ (${n})`;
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
