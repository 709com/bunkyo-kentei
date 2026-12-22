// 文京区民検定（ぶんきょうくみんけんてい）本体
// 画面の言葉は「漢字[よみ]」の書き方で書き、ruby() でふりがな付きにする
(() => {
"use strict";
const CFG = window.KENTEI_CONFIG || {};
const CH = (window.KENTEI_CHARAS || {})[CFG.CHARA] || null;
const LINES = window.KENTEI_LINES || {};
const $ = id => document.getElementById(id);

const LEVELS = {
  5: { name: "5級[きゅう]", sub: "引[ひ]っ越[こ]してきたばかり", pass: 7 },
  4: { name: "4級[きゅう]", sub: "住[す]んで1年[ねん]くらい", pass: 7 },
  3: { name: "3級[きゅう]", sub: "住[す]んで数年[すうねん]", pass: 7 },
  2: { name: "2級[きゅう]", sub: "ガチの区民[くみん]", pass: 7 },
  1: { name: "1級[きゅう]", sub: "課長[かちょう]でも悩[なや]む", pass: 10 }
};
const TITLE = { 5: "5級区民[きゅうくみん]", 4: "4級区民[きゅうくみん]", 3: "3級区民[きゅうくみん]", 2: "2級区民[きゅうくみん]", 1: "一級区民[いっきゅうくみん]" };
const FAIL_TITLE = "区民研修生[くみんけんしゅうせい]";
const KENTEI = "文京区民検定[ぶんきょうくみんけんてい]";
const MARKS = ["あ", "い", "う"];
const PER = 10;

// ---- こまごま -------------------------------------------------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 漢字[よみ] → ルビ（先にエスケープしてから変換）
const ruby = s => esc(s).replace(/([㐀-鿿豈-﫿々〆〇ヵヶ]+)\[([^\]]+)\]/g, "<ruby>$1<rt>$2</rt></ruby>");
const plain = s => String(s ?? "").replace(/\[[^\]]*\]/g, "");
const setR = (id, s) => { $(id).innerHTML = ruby(s); };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const idSalt = id => [...String(id)].reduce((s, c) => s + c.codePointAt(0), 0) % 3;
// 正解は軽く符号化してある（scripts/build_questions.py と対）。0始まりの位置を返す
const answerOf = item => ((Number(item.k) - idSalt(item.id)) % 3 + 3) % 3;
const jstDate = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const jpDate = (d = new Date()) => { const [y, m, dd] = jstDate(d).split("-").map(Number); return `${y}年[ねん]${m}月[がつ]${dd}日[にち]`; };
const safeUrl = u => /^https:\/\//.test(String(u || "")) ? u : "";
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 消えても困らない */ } }
};

// ---- 手ごたえの演出（D44）-------------------------------------
// 「動きを減らす」設定のときは、紙ふぶき・震え・結果発表のためを出さない
const CALM = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const buzz = p => { if (!CALM() && navigator.vibrate) { try { navigator.vibrate(p); } catch { } } };
const getJ = (k, d) => { try { const v = JSON.parse(store.get(k)); return v && typeof v === "object" ? v : d; } catch { return d; } };
// 紙ふぶき：外の部品は使わない。x・y は画面の中の位置（0〜1）
let fxRun = 0;
function confetti(n, x, y, gold) {
  const cv = $("fx"); if (!cv || CALM() || !cv.getContext) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const css = getComputedStyle(document.documentElement);
  const cols = (gold ? ["--gold", "--yellow", "--gold", "--yellow", "--red"] : ["--green", "--red", "--gold", "--yellow", "--ai"]).map(v => css.getPropertyValue(v).trim() || "#a8821f");
  const ps = Array.from({ length: n }, () => {
    const a = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.1, v = 5 + Math.random() * 9;
    return { x: x * W, y: y * H, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .5, c: pick(cols) };
  });
  const run = ++fxRun, t0 = performance.now(), life = n > 40 ? 2600 : 900;
  (function step(t) {
    if (run !== fxRun) return;
    const k = (t - t0) / life;
    ctx.clearRect(0, 0, W, H);
    if (k >= 1) return;
    ctx.globalAlpha = k > .7 ? (1 - k) / .3 : 1;
    ps.forEach(p => {
      p.vy += .28; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore();
    });
    requestAnimationFrame(step);
  })(t0);
}
const at = el => { const r = el.getBoundingClientRect(); return [(r.left + r.width / 2) / innerWidth, (r.top + r.height / 2) / innerHeight]; };

// スタンプ帳：合格した級と、全問正解（金）。このスマホの中だけに残す
// 端末に残した値は、そのまま画面に入れない。"g"（金）か "p"（合格）だけに丸める
function readStamps() {
  const raw = getJ("kentei_stamps", {}), st = {};
  [5, 4, 3, 2, 1].forEach(n => { if (raw[n] === "g" || raw[n] === "p") st[n] = raw[n]; });
  // スタンプ帳ができる前に合格していた人：いまの称号の級だけ、合格のスタンプを補う
  const best = Number(store.get("kentei_best"));
  if (best >= 1 && best <= 5 && !st[best]) st[best] = "p";
  return st;
}
function renderStamps(fresh) {
  const st = readStamps(), box = $("stamps"); if (!box) return;
  if (!Object.keys(st).length) { box.hidden = true; return; }
  box.hidden = false;
  const got = [5, 4, 3, 2, 1].filter(n => st[n]).length, gold = [5, 4, 3, 2, 1].filter(n => st[n] === "g").length;
  box.innerHTML = `<p class="cap">${ruby(`スタンプ帳[ちょう]　${got} ／ 5（金[きん] ${gold}）`)}</p><ol>` + [5, 4, 3, 2, 1].map(n => {
    const s = st[n], label = s === "g" ? "全問正解" : s ? "合格" : "まだ";
    return `<li><span class="stamp ${s || ""}${fresh === n ? " fresh" : ""}" role="img" aria-label="${n}級 ${label}"><span aria-hidden="true"><b>${n}${ruby("級[きゅう]")}</b>${s === "g" ? "金" : s ? "合格" : ""}</span></span></li>`;
  }).join("") + "</ol>";
}
// 今日の一問に答えた日が、何日つづいているか
const dayBefore = d => jstDate(new Date(new Date(d + "T00:00:00+09:00").getTime() - 86400e3));
function renderDays(justNow) {
  const el = $("im-days"); if (!el) return;
  const s = getJ("kentei_days", {}), today = jstDate(), n = Number(s.n) || 0;
  let t = "";
  // 「2日」「3日」は読みが変わるので、「日目[にちめ]」で数える
  if (s.last === today && n >= 1) t = n >= 2 ? ruby("れんぞく ") + `<b>${n}</b>${ruby("日目[にちめ]。")}` : ruby("今日[きょう]の分[ぶん]は 済[す]み。あしたも来[く]ると れんぞく ") + `<b>2</b>${ruby("日目[にちめ]。")}`;
  else if (s.last === dayBefore(today) && n >= 1) t = ruby(n >= 2 ? `きのうで れんぞく ${n}日目[にちめ]。今日[きょう]も答[こた]えると ` : "きのうも 答[こた]えた。今日[きょう]も答[こた]えると れんぞく ") + `<b>${n + 1}</b>${ruby("日目[にちめ]。")}`;
  el.hidden = !t; el.innerHTML = t;
  if (justNow && t && s.last === today && n >= 2) { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
}
function markDay() {
  const s = getJ("kentei_days", {}), today = jstDate();
  if (s.last === today) return;
  const n = s.last === dayBefore(today) ? (Number(s.n) || 0) + 1 : 1;
  store.set("kentei_days", JSON.stringify({ last: today, n }));
}

// ---- キャラクター ---------------------------------------------
function say(elId, scene, extra) {
  const el = $(elId); if (!el) return;
  if (!CH) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `${CH.svg}<span class="bubble">${ruby(pick(LINES[scene] || [""]))}</span>`;
  el.setAttribute("aria-hidden", "true");
  el.classList.remove("hop");
  if (extra) { void el.offsetWidth; el.classList.add(extra); }
}

// ---- タブ -----------------------------------------------------
const TABS = ["kentei", "meibo", "faq"];
function showTab(name) {
  TABS.forEach(t => {
    $("tab-" + t).setAttribute("aria-selected", String(t === name));
    $("p-" + t).hidden = t !== name;
  });
  if (name === "meibo") renderMeibo();
}
TABS.forEach(t => $("tab-" + t).addEventListener("click", () => showTab(t)));

// ---- フォームのリンク ----------------------------------------
document.querySelectorAll(".formlink-report").forEach(a => { if (CFG.FORM_REPORT) { a.href = CFG.FORM_REPORT; a.target = "_blank"; a.rel = "noopener"; } });
document.querySelectorAll(".formlink-submit").forEach(a => { if (CFG.FORM_SUBMIT) { a.href = CFG.FORM_SUBMIT; a.target = "_blank"; a.rel = "noopener"; } });

// ---- 問題の読み込み -------------------------------------------
const BANK = {};
async function loadBank() {
  const d = jstDate();
  await Promise.all([5, 4, 3, 2, 1].map(async n => {
    try {
      const r = await fetch(`questions/${n}.json?d=${d}`, { cache: "no-cache" });
      const j = await r.json();
      BANK[n] = Array.isArray(j.items) ? j.items : [];
      if (j.dev) $("devbanner").hidden = false;
    } catch { BANK[n] = []; }
  }));
}

// ---- トップ ---------------------------------------------------
let oneCount = 0, freshStamp = 0;
function buildLevels() {
  const box = $("levels"); box.innerHTML = "";
  [5, 4, 3, 2, 1].forEach(n => {
    const L = LEVELS[n];
    const b = document.createElement("button");
    b.className = "lv"; b.type = "button";
    const sub = n === 1 ? `${L.sub}（合格者[ごうかくしゃ] ${oneCount}人[にん]）` : L.sub;
    b.innerHTML = `<span class="num">${n}</span><span class="name">${ruby(L.name)}<span class="sub">${ruby(sub)}</span></span><span class="go" aria-hidden="true">›</span>`;
    if ((BANK[n] || []).length < PER) { b.disabled = true; b.title = "準備中"; }
    b.addEventListener("click", () => start(n));
    box.appendChild(b);
  });
  const best = Number(store.get("kentei_best"));
  if (best >= 1 && best <= 5) { $("mybest").hidden = false; setR("mybest", `あなたの今[いま]の称号[しょうごう]：${TITLE[best]}`); }
  renderStamps(freshStamp); freshStamp = 0;
}

// 今日の一問：日付から決まる1問（同じ日は全員同じ）。各級10問固定なので、合格の基準がきびしい2・1級からは出さない（D43）
function ichimon() {
  const all = [5, 4, 3].flatMap(n => (BANK[n] || []).map(it => ({ ...it, lv: n }))).sort((a, b) => a.id < b.id ? -1 : 1);
  if (!all.length) return;
  const d = jstDate();
  let h = 2166136261; for (const c of d) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const it = all[h % all.length];
  $("ichimon").hidden = false;
  setR("im-when", `${jpDate()}（${LEVELS[it.lv].name}の問題[もんだい]）`);
  $("im-q").innerHTML = ruby(it.q);
  const ans = answerOf(it);
  const order = shuffle([0, 1, 2]);
  const box = $("im-choices");
  box.innerHTML = order.map((ci, pos) => `<button class="ch" type="button" data-ci="${ci}"><span class="mk">${MARKS[pos]}</span><span>${ruby(it.c[ci])}</span></button>`).join("");
  box.querySelectorAll(".ch").forEach(b => b.addEventListener("click", () => {
    const ci = Number(b.dataset.ci), ok = ci === ans;
    box.querySelectorAll(".ch").forEach(x => { x.disabled = true; const xi = Number(x.dataset.ci); if (xi === ans) x.classList.add("ok"); else if (xi === ci) x.classList.add("ng"); });
    $("im-judge").innerHTML = judgeHtml(ok, it, !ok);
    if (ok) { b.classList.add("glow"); buzz(30); confetti(14, ...at(b)); }
    markDay(); renderDays(true);
  }));
  renderDays(false);
  fitOneLine(box);
}

// 選択肢が2行になるときだけ、文字を少し小さく（0.8倍まで）
function fitOneLine(box) {
  box.querySelectorAll(".ch > span:last-child").forEach(s => {
    s.style.fontSize = "";
    const lh = parseFloat(getComputedStyle(s).lineHeight) || 30;
    let size = 1;
    while (size > 0.8 && s.getBoundingClientRect().height > lh * 1.5) {
      size = Math.round((size - 0.05) * 100) / 100;
      s.style.fontSize = size + "em";
    }
  });
}
const fitAll = () => ["choices", "im-choices"].forEach(id => { const b = $(id); if (b && b.offsetParent) fitOneLine(b); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
window.addEventListener("resize", fitAll);

// ---- 出題 -----------------------------------------------------
const MARU = `<svg viewBox="0 0 64 64" fill="none" stroke="var(--green)" stroke-width="6" stroke-linecap="round"><path d="M33 9c-14 1-24 12-23 25 1 12 11 21 23 21 13 0 23-11 22-24C54 19 45 10 34 9"/></svg>`;
const BATSU = `<svg viewBox="0 0 64 64" fill="none" stroke="var(--red)" stroke-width="6" stroke-linecap="round"><path d="M14 12l37 40M50 13L13 51"/></svg>`;
function judgeHtml(ok, it, shake) {
  const w = ok ? pick(["正解[せいかい]", "お見事[みごと]", "さすが"]) : pick(["残念[ざんねん]", "惜[お]しい", "うーん"]);
  const src = safeUrl(it.src) ? `<div class="src"><a href="${esc(it.src)}" target="_blank" rel="noopener">${ruby("出典[しゅってん]")}</a>${it.note ? `（${esc(it.note)}）` : ""}</div>` : "";
  return `<div class="judge ${ok ? "hit" : shake ? "shake" : ""}">${ok ? MARU : BATSU}<div><div>${ruby(w)}</div><div class="exp">${ruby(it.e)}</div>${src}</div></div>`;
}

let cur = null, idx = 0, set = [], picks = [], hits = [], run = 0;
function start(n) {
  cur = n; idx = 0; picks = []; hits = []; run = 0;
  set = shuffle([...(BANK[n] || [])]).slice(0, PER).map(it => ({ it, order: shuffle([0, 1, 2]) }));
  if (set.length < PER) return;
  $("home").hidden = true; $("result").hidden = true; $("quiz").hidden = false;
  document.body.classList.add("quizmode");
  // スマホの「戻る」で級えらびに戻れるように
  if (!(history.state && history.state.quiz)) { try { history.pushState({ quiz: 1 }, ""); } catch { } }
  show(); window.scrollTo({ top: 0 });
}
function show() {
  const { it, order } = set[idx];
  $("bar").innerHTML = set.map((_, i) => `<i class="${i < hits.length ? (hits[i] ? "on" : "off") : ""}"></i>`).join("");
  $("qnum").innerHTML = `<span>${ruby(LEVELS[cur].name)}</span><span>${ruby(`第[だい]${idx + 1}問[もん]`)} ／ 10</span>`;
  $("qtext").innerHTML = ruby(it.q);
  $("choices").innerHTML = order.map((ci, pos) => `<button class="ch" type="button" data-ci="${ci}"><span class="mk">${MARKS[pos]}</span><span>${ruby(it.c[ci])}</span></button>`).join("");
  $("judge").innerHTML = ""; $("next").hidden = true; $("streak").hidden = true;
  showNeed();
  document.querySelectorAll("#choices .ch").forEach(b => b.addEventListener("click", () => answer(Number(b.dataset.ci))));
  fitOneLine($("choices"));
}
// 合格まで あと何問か
function showNeed() {
  const L = LEVELS[cur], s = hits.filter(Boolean).length, left = PER - hits.length, need = L.pass - s, el = $("need");
  el.className = "need";
  if (need <= 0) { el.className = "need reach"; setR("need", "合格[ごうかく]ラインに届[とど]きました。"); }
  else if (need > left) setR("need", "合格[ごうかく]には もう届[とど]きません。最後[さいご]まで どうぞ。");
  else setR("need", `合格[ごうかく]まで あと${need}問[もん]`);
}
function answer(ci) {
  if (picks.length > idx) return;
  const { it } = set[idx]; const ans = answerOf(it); const ok = ci === ans;
  picks.push(ci + 1); hits.push(ok);
  document.querySelectorAll("#choices .ch").forEach(b => { b.disabled = true; const x = Number(b.dataset.ci); if (x === ans) b.classList.add("ok"); else if (x === ci) b.classList.add("ng"); });
  $("judge").innerHTML = judgeHtml(ok, it, true);
  $("bar").children[idx].className = ok ? "on new" : "off";
  run = ok ? run + 1 : 0;
  const st = $("streak");
  if (ok) {
    const hit = [...document.querySelectorAll("#choices .ch")].find(b => Number(b.dataset.ci) === ans);
    if (hit) { hit.classList.add("glow"); confetti(run >= 5 ? 26 : 14, ...at(hit), run >= 5); }
    buzz(run >= 3 ? [30, 40, 30] : 30);
  } else buzz(80);
  if (run >= 2) {
    st.hidden = false; st.className = "streak go" + (run >= 8 ? " s8" : run >= 5 ? " s5" : run >= 3 ? " s3" : "");
    setR("streak", `${run}問[もん]れんぞく${run >= 8 ? "！！！" : run >= 5 ? "！！" : run >= 3 ? "！" : ""}`);
  } else st.hidden = true;
  showNeed();
  say("chara-home", ok ? "ok" : "ng");
  $("next").hidden = false; setR("next", idx === set.length - 1 ? "結果[けっか]を見[み]る" : "次[つぎ]へ"); $("next").focus();
}
$("next").addEventListener("click", () => { idx++; if (idx < set.length) show(); else finish(); });
$("quit").addEventListener("click", goHome);

// ---- 結果 -----------------------------------------------------
let last = null;
function finish() {
  const L = LEVELS[cur], s = hits.filter(Boolean).length, pass = s >= L.pass;
  last = { level: cur, score: s, pass, qids: set.map(x => x.it.id), answers: picks.slice(), registered: false };
  $("quiz").hidden = true; $("result").hidden = false;
  document.body.classList.remove("quizmode");
  $("certwrap").hidden = true; $("regmsg").hidden = true; $("regmsg").className = "reg";
  $("name").value = ""; $("name").disabled = false; $("nanoru").disabled = false; $("hp").value = "";
  setR("rlevel", `${KENTEI} ${L.name}`);
  const big = $("rbig"), res = $("result"), up = $("rup");
  const before = Number(store.get("kentei_best")) || 9, stamps = readStamps(), had = stamps[cur];
  const rose = pass && cur < before, perfect = s === PER;
  up.hidden = true;
  let shown = false;
  const reveal = () => {
    if (shown) return; shown = true;
    res.classList.remove("rolling"); big.classList.remove("roll");
    say("chara-home", pass ? "pass" : "fail", pass ? "hop" : "");
    big.innerHTML = ruby(pass ? "合格[ごうかく]！" : "不合格[ふごうかく]…");
    big.classList.remove("pop"); void big.offsetWidth; big.classList.add("pop");
    if (rose) {
      up.hidden = false;
      setR("rup", before <= 5 ? `昇格[しょうかく]：${TITLE[before]} → ${TITLE[cur]}` : `称号[しょうごう]を 手[て]に入[い]れた：${TITLE[cur]}`);
      up.classList.remove("rise"); void up.offsetWidth; up.classList.add("rise");
    }
    if (pass) { buzz(perfect ? [40, 60, 40, 60, 120] : [40, 60, 80]); confetti(perfect ? 160 : 90, .5, .35, perfect); }
    else buzz(120);
  };
  if (CALM()) reveal();
  else {
    // 結果発表のため：数字がまわってから止まる
    res.classList.add("rolling"); big.classList.remove("pop"); big.classList.add("roll");
    const t0 = performance.now(), mine = last;
    $("chara-home").hidden = true;   // ためのあいだは、キャラクターに先に言わせない
    // 画面を裏に回しても、かならず結果が出るようにする
    setTimeout(() => { if (last === mine && !$("result").hidden) reveal(); }, 2200);
    (function spin(t) {
      if (shown) return;
      if (last !== mine || $("result").hidden) { res.classList.remove("rolling"); return; }
      if (t - t0 > 1500) return reveal();
      big.textContent = `${Math.floor(Math.random() * 11)} ／ 10`;
      setTimeout(() => requestAnimationFrame(spin), 60 + (t - t0) / 12);
    })(t0);
  }
  setR("rscore", `10問中[もんちゅう] ${s}問[もん]正解[せいかい]（合格[ごうかく]は${L.pass}問[もん]から）`);
  setR("rmsg", pass
    ? `今日[きょう]からあなたは「${TITLE[cur]}」を名乗[なの]れます。` + (s === 10 ? "全問正解[ぜんもんせいかい]。" : "何[なに]ももらえませんが。")
    : cur === 1 && s === 9 ? `あと1問[もん]でした。今日[きょう]は「${FAIL_TITLE}」。`   // 1級だけ言い方を変える
    : s === L.pass - 1 ? `あと1問[もん]。今日[きょう]は「${FAIL_TITLE}」。`
    : (s >= 5 ? `あと少[すこ]し。今日[きょう]は「${FAIL_TITLE}」。` : `引[ひ]っ越[こ]してきたばかり？ 今日[きょう]は「${FAIL_TITLE}」。`));
  if (pass) {
    setR("namelabel", "ニックネームで名乗[なの]る");
    setR("nanoru", "名乗[なの]る");
    setR("namehint", "本名[ほんみょう]は書[か]かないでね。名簿[めいぼ]に載[の]ります。");
  } else {
    setR("namelabel", "名前[なまえ]を入[い]れて受験証[じゅけんしょう]を出[だ]す");
    setR("nanoru", "受験証[じゅけんしょう]を出[だ]す");
    setR("namehint", "名簿[めいぼ]には載[の]りません。名前[なまえ]はなくてもいいよ。");
  }
  const text = shareText();
  $("copy").style.whiteSpace = ""; setR("copy", "シェアの文章[ぶんしょう]をコピー");
  $("copy").onclick = () => {
    const full = `${text}\n${CFG.SITE_URL || location.href}`;
    (navigator.clipboard ? navigator.clipboard.writeText(full) : Promise.reject())
      .then(() => { $("copy").textContent = "コピーしました"; })
      .catch(() => { $("copy").style.whiteSpace = "pre-line"; $("copy").textContent = full; });
  };
  $("xpost").href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(CFG.SITE_URL || location.href)}`;
  if (pass) {
    const best = Number(store.get("kentei_best")) || 9; if (cur < best) store.set("kentei_best", String(cur));
    const now = perfect ? "g" : "p";
    if (had !== "g" && had !== now) { stamps[cur] = now; store.set("kentei_stamps", JSON.stringify(stamps)); freshStamp = cur; }
  }
  window.scrollTo({ top: 0 });
}
const shareTitle = n => plain(TITLE[n]).replace("区民", "文京区民");
function shareText() {
  const L = LEVELS[cur], s = last.score;
  // シェアの文章は改行つき。称号は、サイトを知らない人にも伝わるよう「5級文京区民」と書く（D45）
  return last.pass
    ? `私は${shareTitle(cur)}です‼️\n📝${plain(KENTEI)}（非公式） ${plain(L.name)}\n🌸合格（${s}/10）\n\n#文京区民検定`
    : `${plain(FAIL_TITLE)}になりました…\n📝${plain(KENTEI)}（非公式） ${plain(L.name)}\n💧不合格（${s}/10）\n\n#文京区民検定`;
}
const nameLen = s => [...s].length;
$("nameform").addEventListener("submit", async ev => {
  ev.preventDefault();
  if (!last) return;
  const name = $("name").value.trim();
  const msg = $("regmsg");
  const tell = (t, err) => { msg.hidden = false; msg.textContent = t; msg.className = "reg" + (err ? " err" : ""); };
  if (nameLen(name) > 12) return tell("名前は12文字までです。", true);
  if (!last.pass) { drawCert({ name: name || "名前なし" }); return; }
  if (last.registered) return;
  if (!name) return tell("ニックネームを入れてください。", true);
  if (!CFG.GAS_URL) {
    tell("いまは名簿の準備中です。番号なしで合格証を出します。", false);
    drawCert({ name });
    return;
  }
  $("nanoru").disabled = true; tell("送っています…", false);
  try {
    const r = await fetch(CFG.GAS_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "register", level: last.level, qids: last.qids, answers: last.answers, name, hp: $("hp").value })
    });
    const j = await r.json();
    if (j && j.ok) {
      last.registered = true; $("name").disabled = true;
      tell(`あなたは第${j.number}番目の区民。名簿には「${j.display_name}」で載ります。`, false);
      drawCert({ name, number: j.number });
      meiboCache = null; loadList();
    } else {
      $("nanoru").disabled = false;
      tell((j && j.message) || "うまく送れませんでした。もう一度ためしてください。", true);
    }
  } catch {
    $("nanoru").disabled = false;
    tell("いまつながりません。番号なしで合格証を出します。あとでもう一度ためしてください。", true);
    drawCert({ name });
  }
});
$("retry").addEventListener("click", () => start(cur));
$("back").addEventListener("click", goHome);
window.addEventListener("popstate", () => { if (!$("quiz").hidden || !$("result").hidden) goHome(true); });
function goHome(fromBack) {
  if (fromBack !== true && history.state && history.state.quiz) { history.back(); return; }
  document.body.classList.remove("quizmode");
  $("quiz").hidden = true; $("result").hidden = true; $("home").hidden = false;
  say("chara-home", "home"); buildLevels(); window.scrollTo({ top: 0 });
}

// ---- 合格証（縦書きの賞状を canvas で描いて PNG に） -----------
const ROT = new Set([..."ー－—―〜～「」『』（）()…‥＝=-"]);
const SMALL = new Set([..."ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ"]);
const PUNCT = new Set([..."、。，．"]);
function vtext(ctx, text, x, y, size, opt = {}) {
  // x：列の中心、y：上端。opt.bottom を渡すと下そろえ
  const step = size * (opt.spacing || 1.08);
  const toks = [];
  for (const m of String(text).matchAll(/[0-9]+|./gu)) {
    const t = m[0];
    if (/^[0-9]{5,}$/.test(t)) toks.push(...t); else toks.push(t);
  }
  const len = toks.reduce((s, t) => s + (t === " " || t === "　" ? 0.5 : 1), 0) * step;
  let cy = opt.bottom != null ? opt.bottom - len : y;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const t of toks) {
    if (t === " " || t === "　") { cy += step * 0.5; continue; }
    const mid = cy + step / 2;
    ctx.save();
    if (/^[0-9]{2,4}$/.test(t)) {
      ctx.translate(x, mid); const w = ctx.measureText(t).width; const sc = Math.min(1, size * 0.95 / w); ctx.scale(sc, 1); ctx.fillText(t, 0, 0);
    } else if (ROT.has(t)) {
      ctx.translate(x, mid); ctx.rotate(Math.PI / 2); ctx.fillText(t, 0, 0);
    } else if (SMALL.has(t)) {
      ctx.fillText(t, x + size * 0.1, mid - size * 0.1);
    } else if (PUNCT.has(t)) {
      ctx.fillText(t, x + size * 0.55, mid - size * 0.55);
    } else ctx.fillText(t, x, mid);
    ctx.restore();
    cy += step;
  }
  return cy;
}
function fitSize(text, size, maxLen) {
  const n = [...String(text)].length;
  return Math.min(size, Math.floor(maxLen / (n * 1.08)));
}
async function charaImage() {
  if (!CH) return null;
  const svg = CH.svg.replace(/currentColor/g, "#1f2937").replace(/var\(--paper,([^)]+)\)/g, "$1").replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" ');
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  try { await img.decode(); return img; } catch { return null; }
}
async function drawCert({ name, number }) {
  const W = 1000, H = 1414, pass = last.pass, lv = last.level, L = LEVELS[lv];
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  const FONT = '"Zen Old Mincho","Hiragino Mincho ProN","Yu Mincho",serif';
  const lvName = plain(L.name), title = plain(TITLE[lv]), fail = plain(FAIL_TITLE);
  // 賞状らしく漢数字で（年は一字ずつ、月日と点数は十を使う）
  const KD = "〇一二三四五六七八九";
  const kj = n => n < 10 ? KD[n] : (n < 20 ? "十" : KD[Math.floor(n / 10)] + "十") + (n % 10 ? KD[n % 10] : "");
  const [yy, mm, dd] = jstDate().split("-").map(Number);
  const today = `${[...String(yy)].map(c => KD[c]).join("")}年${kj(mm)}月${kj(dd)}日`;
  try { await document.fonts.load(`700 90px "Zen Old Mincho"`, "合格証受験" + name + title + fail + "殿文京区民検定第番目のあなたはにされましたよってここにと認めます問中正解年月日0123456789〇一二三四五六七八九十之印挑戦"); } catch { }
  // 紙
  ctx.fillStyle = "#fffaf0"; ctx.fillRect(0, 0, W, H);
  // 飾り枠（二重線＋あいだに小さな丸）
  const gold = "#a87a22", ink = "#1f2937";
  ctx.strokeStyle = gold; ctx.lineWidth = 10; ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.lineWidth = 3; ctx.strokeRect(70, 70, W - 140, H - 140);
  ctx.fillStyle = gold;
  const dots = (x0, y0, x1, y1, n) => { for (let i = 0; i <= n; i++) { const t = i / n; ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 5, 0, Math.PI * 2); ctx.fill(); } };
  dots(56, 56, W - 56, 56, 34); dots(56, H - 56, W - 56, H - 56, 34); dots(56, 56, 56, H - 56, 48); dots(W - 56, 56, W - 56, H - 56, 48);
  ctx.strokeStyle = gold; ctx.lineWidth = 3;
  [[90, 90, 1, 1], [W - 90, 90, -1, 1], [90, H - 90, 1, -1], [W - 90, H - 90, -1, -1]].forEach(([x, y, sx, sy]) => {
    ctx.beginPath(); ctx.arc(x + sx * 22, y + sy * 22, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + sx * 22, y + sy * 22, 10, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.fillStyle = ink;
  const top = 150, bottom = H - 150, maxLen = bottom - top;
  // 列を右から並べる（gap＝次の列までの距離）
  const cols = [];
  cols.push({ t: pass ? "合格証" : "受験証", size: 110, w: 700, gap: 140 });
  cols.push({ t: `${name}　殿`, size: 66, w: 700, gap: 115, indent: 120 });
  const body = pass
    ? ["あなたは文京区民検定", `${lvName}に合格されました`, `よってここに「${title}」と`, "認めます"]
    : ["あなたは文京区民検定", `${lvName}に挑戦されました`, `よってここに「${fail}」と`, "認めます"];
  body.forEach((t, i) => cols.push({ t, size: 54, w: 700, gap: i === body.length - 1 ? 95 : 72, indent: i === 0 ? 0 : 54 }));
  cols.push({ t: `十問中 ${kj(last.score)}問正解`, size: 40, w: 700, gap: 56, indent: 260 });
  if (number) cols.push({ t: `第${number}番目の区民`, size: 40, w: 700, gap: 56, indent: 260 });
  cols.push({ t: today, size: 42, w: 700, gap: 0, indent: 120 });
  let x = W - 150;
  // 列が多いとき（番号つき）は、いちばん左の発行元と印が枠からはみ出さないように、列の間を少し詰める
  const room = (W - 150) - (150 + 64), need = cols.reduce((s, c) => s + c.gap, 0);
  if (need > room) cols.forEach(c => { c.gap = c.gap * room / need; });
  for (const c of cols) {
    const size = fitSize(c.t, c.size, maxLen - (c.indent || 0));
    ctx.font = `${c.w} ${size}px ${FONT}`;
    vtext(ctx, c.t, x, top + (c.indent || 0), size);
    x -= c.gap;
  }
  // 発行元と印（いちばん左の列、下そろえ）
  const ix = Math.min(x - 64, 150);
  ctx.font = `700 50px ${FONT}`;
  vtext(ctx, "文京区民検定", ix, 0, 50, { bottom: bottom - 144 });
  ctx.save();
  ctx.translate(ix, bottom - 64); ctx.rotate(-0.08);
  ctx.strokeStyle = "#c8372d"; ctx.fillStyle = "#c8372d"; ctx.lineWidth = 6;
  ctx.strokeRect(-56, -56, 112, 112); ctx.lineWidth = 2; ctx.strokeRect(-46, -46, 92, 92);
  ctx.font = `700 40px ${FONT}`;
  vtext(ctx, "検定", 18, -44, 40, { spacing: 1.1 }); vtext(ctx, "之印", -18, -44, 40, { spacing: 1.1 });
  ctx.restore();
  // キャラ（左下に小さく）
  const ci = await charaImage();
  if (ci) { ctx.globalAlpha = .9; ctx.drawImage(ci, ix + 80, bottom - 124, 100, 100); ctx.globalAlpha = 1; }
  // 公式の検定と見まちがえられないように、画像の中にも一言（画像だけが出回っても伝わるように）
  ctx.fillStyle = "#56635d"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText("※文京区の公式の検定ではありません", W / 2, H - 88);
  ctx.textAlign = "start";
  // 表示と保存
  const url = cv.toDataURL("image/png");
  $("certimg").src = url;
  $("certimg").alt = `${pass ? "合格証" : "受験証"}：${name} 殿 ${pass ? title : fail}`;
  $("certdl").href = url; $("certdl").download = `bunkyo-kentei-${lv}kyu.png`;
  const w = $("certwrap"); w.hidden = false; w.classList.remove("rise"); void w.offsetWidth; w.classList.add("rise");
  w.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
}

// ---- 名簿 -----------------------------------------------------
let meiboCache = null;
async function loadList() {
  if (!CFG.GAS_URL) return null;
  if (meiboCache) return meiboCache;
  try {
    const r = await fetch(`${CFG.GAS_URL}?list=1`);
    const j = await r.json();
    if (!j || !j.ok) return null;
    meiboCache = j;
    oneCount = Number(j.counts && j.counts["1"]) || 0;
    $("zero-count").textContent = String(oneCount);
    setR("faq-one", oneCount > 0
      ? `いままでに${oneCount}人[にん]が合格[ごうかく]しました。10問[もん]すべて正解[せいかい]で合格[ごうかく]です。`
      : "いまのところ誰[だれ]も受[う]かっていません。10問[もん]すべて正解[せいかい]で合格[ごうかく]です。");
    if (j.last_patrol) {
      const days = (Date.now() - new Date(j.last_patrol).getTime()) / 86400e3;
      $("patrol").hidden = !(days >= (CFG.PATROL_STALE_DAYS || 3));
    }
    if (!$("home").hidden) buildLevels();
    return j;
  } catch { return null; }
}
async function renderMeibo() {
  say("chara-meibo", "meibo");
  const body = $("meibo-body");
  const j = await loadList();
  if (!j) { body.innerHTML = `<p class="note">${ruby("いま名簿[めいぼ]を読[よ]み込[こ]めません。")}${CFG.GAS_URL ? ruby("少[すこ]したってから見[み]てください。") : ruby("（準備中[じゅんびちゅう]）")}</p>`; return; }
  const lv = j.levels || {}, cnt = j.counts || {};
  let h = `<h3>${ruby(TITLE[1])}</h3><div class="one">${ruby("合格者[ごうかくしゃ]")}<b>${Number(cnt["1"]) || 0}${ruby("人[にん]")}</b></div>`;
  if ((lv["1"] || []).length) h += list(lv["1"]);
  [2, 3, 4, 5].forEach(n => {
    h += `<h3>${ruby(TITLE[n])}（${Number(cnt[n]) || 0}${ruby("人[にん]")}）</h3>`;
    h += (lv[n] || []).length ? list(lv[n]) : `<p class="note">${ruby("まだ誰[だれ]もいません。")}</p>`;
  });
  body.innerHTML = h;
  function list(a) { return `<ol>${a.map(p => `<li>${esc(p.name)} <small>第${Number(p.n) || "?"}番</small></li>`).join("")}</ol>`; }
}

// ---- はじめ ---------------------------------------------------
say("chara-home", "home"); say("chara-faq", "faq");
loadBank().then(() => { buildLevels(); ichimon(); });
loadList();
})();
