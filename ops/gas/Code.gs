/**
 * ぶんきょうくみんけんてい — 受付・採点・名簿配信・巡回口（Google Apps Script）
 *
 * スプレッドシートに「コンテナバインド」して使う（拡張機能 → Apps Script）。
 * サイト側との約束は ops/gas/API.md。設計は ops/bunkyo-kentei-sekkei.md 第5章と DECISIONS.md。
 *
 * 方針
 *  - 送られてきた値は信用しない。採点は必ずここでやり直す
 *  - 名簿は削除しない。非表示は visible=FALSE にするだけ
 *  - IP・端末情報は取らない・保存しない
 *  - 合言葉（EXPORT_TOKEN / ADMIN_TOKEN）はスクリプトプロパティから読む。コードには書かない
 *  - 書き込みは LockService で排他
 *  - 時刻はすべて日本時間（Asia/Tokyo）
 *
 * 初回だけ setup() をエディタから実行する（シート・見出し・運用キー・NGワード初期値を作る）。
 */

// ======================================================================
// 定数
// ======================================================================

var TZ = 'Asia/Tokyo';

var SHEET = {
  QUESTIONS: '問題',
  ROSTER: '名簿',
  NG: 'NGワード',
  REPORTS: '通報',
  SUBMISSIONS: '投稿',
  OPS: '運用'
};

var HEADERS = {};
HEADERS[SHEET.QUESTIONS] = ['id', 'level', 'genre', 'question', 'choice1', 'choice2', 'choice3', 'answer',
  'explanation', 'source_url', 'source_note', 'verified_on', 'freshness', 'status', 'memo'];
HEADERS[SHEET.ROSTER] = ['datetime', 'level', 'title', 'name', 'display_name', 'number', 'score', 'visible'];
HEADERS[SHEET.NG] = ['word'];
HEADERS[SHEET.OPS] = ['key', 'value'];

// 運用シートの初期キー
var OPS_KEYS = ['last_patrol', 'last_row_名簿', 'last_row_通報', 'last_row_投稿'];

// 名簿の列番号（1始まり）
var COL = { DATETIME: 1, LEVEL: 2, TITLE: 3, NAME: 4, DISPLAY: 5, NUMBER: 6, SCORE: 7, VISIBLE: 8 };

var QUESTIONS_PER_EXAM = 10;
var NAME_MAX = 12;
var LIST_PER_LEVEL = 50;
var LIST_CACHE_SEC = 300;
var LIST_CACHE_KEY = 'list_v1';
var LOCK_WAIT_MS = 10000;

// 級ごとの称号
var TITLES = { 5: '5きゅうくみん', 4: '4きゅうくみん', 3: '3きゅうくみん', 2: '2きゅうくみん', 1: 'いっきゅうくみん' };

// 合格基準（正解数）
var PASS_MARK = { 5: 7, 4: 7, 3: 7, 2: 7, 1: 10 };

// 失敗時のひらがな説明
var MESSAGES = {
  invalid: 'おくられてきた ないようが ただしく ありません。もういちど けんていを うけてください。',
  fail: 'さいてんの けっか、ごうかくに なりませんでした。',
  name_empty: 'なまえを いれてください。',
  name_long: 'なまえは 12もじ いないに してください。',
  name_ng: 'この なまえは つかえません。べつの なまえに してください。',
  daily_limit: 'おなじ なまえで おなじ きゅうは 1にちに 1かいまで です。あしたまた どうぞ。',
  busy: 'いま こんでいます。すこし まってから もういちど おしてください。',
  forbidden: 'あいことばが ちがいます。'
};

// NGワードの初期値（ops/gas/ngwords.txt と同じ内容）。
// 検査は「正規化（全角半角・大小・カタカナ→ひらがな・区切り記号除去）した名前に部分一致」で行う。
// 部分一致なので、ふつうの言葉に含まれやすい短い語（例：「えた」「かす」「おし」）は入れない。
var NG_WORDS_INITIAL = [
  // 差別・侮蔑
  'ちょん', 'ちゃんころ', 'しなじん', 'くろんぼ', 'けとう', 'つんぼ', 'めくら', 'かたわ', 'きちがい', 'きちく',
  'がいじ', 'ちえおくれ', 'せいしんびょう', 'ぶらくみん', 'えたひにん', 'どじん', 'とさつ', 'あいのこ', 'ぱんぱん',
  'かんこくじんしね', 'にほんじんしね', 'がいじんしね', 'ちょうせんじんしね', 'ざいにちしね',
  // 死・暴力・攻撃
  'しね', 'ころす', 'ころして', 'ころすぞ', 'しんでくれ', 'しんどけ', 'くたばれ', 'くたばる', 'じさつしろ', 'ぶっころ',
  'ぶんなぐる', 'さつがい', 'ばくはしろ', 'ばくはする', 'さつじん',
  // 侮辱・罵倒
  'くそ', 'ばか', 'あほ', 'まぬけ', 'のろま', 'ぶす', 'でぶ', 'きもい', 'きしょい', 'うざい',
  'ばかやろう', 'くそやろう', 'どぶす', 'ぶさいく', 'きもおた', 'ちんぴら', 'やくざ', 'ごろつき', 'ごくつぶし', 'ちしょう',
  'がいきち', 'めんへら', 'きょうじん', 'いかれ', 'いんきゃ',
  // 性的な語
  'せっくす', 'せくす', 'ちんこ', 'ちんちん', 'ちんぽ', 'まんこ', 'おまんこ', 'おめこ', 'きんたま', 'ぺにす',
  'ばぎな', 'おっぱい', 'ちくび', 'えっち', 'えろい', 'えろえろ', 'ぽるの', 'あだると', 'ふぇら', 'なかだし',
  'ざーめん', 'ごうかん', 'れいぷ', 'えんこう', 'うりせん', 'ぱんつ', 'ぬーど', 'おなにー', 'しこる', 'ほうけい',
  'ろりこん', 'えんじょこうさい', 'ふうぞく', 'せいよく', 'はつじょう',
  // 排泄・下品
  'うんこ', 'うんち', 'おしっこ', 'くそったれ', 'げろ',
  // 個人攻撃に使われる語
  'ふりん', 'はんざいしゃ', 'ぜんかもの', 'さぎし', 'ばいしゅん', 'ばいた', 'やりまん', 'かねもらった', 'わいろ',
  // 英語
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'penis', 'vagina', 'sex', 'porn',
  'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'nazi', 'hitler', 'asshole', 'bastard'
];

// ======================================================================
// 入口（ウェブアプリ）
// ======================================================================

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.list === '1') {
      return jsonOut(getListCached());
    }
    if (p.export === '1') {
      if (!checkToken('EXPORT_TOKEN', p.token)) {
        return jsonOut({ ok: false });
      }
      return jsonOut(exportQuestions());
    }
    return jsonOut({ ok: false, reason: 'invalid', message: MESSAGES.invalid });
  } catch (err) {
    return jsonOut({ ok: false, reason: 'error', message: 'えらーが おきました。' });
  }
}

function doPost(e) {
  try {
    var body = parseBody(e);
    if (!body || typeof body !== 'object') {
      return jsonOut({ ok: false, reason: 'invalid', message: MESSAGES.invalid });
    }
    switch (body.action) {
      case 'register':
        return jsonOut(handleRegister(body));
      case 'new_rows':
      case 'hide':
      case 'patrol_done':
        if (!checkToken('ADMIN_TOKEN', body.admin_token)) {
          return jsonOut({ ok: false, reason: 'forbidden', message: MESSAGES.forbidden });
        }
        if (body.action === 'new_rows') return jsonOut(handleNewRows());
        if (body.action === 'hide') return jsonOut(handleHide(body));
        return jsonOut(handlePatrolDone(body));
      default:
        return jsonOut({ ok: false, reason: 'invalid', message: MESSAGES.invalid });
    }
  } catch (err) {
    return jsonOut({ ok: false, reason: 'error', message: 'えらーが おきました。' });
  }
}

function parseBody(e) {
  if (!e || !e.postData || !e.postData.contents) return null;
  try {
    return JSON.parse(e.postData.contents);
  } catch (err) {
    return null;
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ======================================================================
// 1. 名簿登録
// ======================================================================

function handleRegister(body) {
  var level = Number(body.level);
  var rawName = (typeof body.name === 'string') ? body.name : '';

  // ハニーポット：見えない欄に何か入っていたら、偽の成功を返して何も書かない
  if (body.hp !== undefined && body.hp !== null && String(body.hp) !== '') {
    var fakeTitle = TITLES[level] || TITLES[5];
    var fakeName = Array.from(rawName.trim()).slice(0, NAME_MAX).join('') || 'なまえ';
    return { ok: true, title: fakeTitle, number: 0, display_name: fakeName };
  }

  // 形式
  if (!(level >= 1 && level <= 5 && level === Math.floor(level))) {
    return fail('invalid');
  }
  if (!Array.isArray(body.qids) || body.qids.length !== QUESTIONS_PER_EXAM) return fail('invalid');
  if (!Array.isArray(body.answers) || body.answers.length !== QUESTIONS_PER_EXAM) return fail('invalid');

  var qids = body.qids.map(function (q) { return String(q).trim(); });
  var answers = body.answers.map(function (a) { return Number(a); });
  for (var i = 0; i < answers.length; i++) {
    if (!(answers[i] === 1 || answers[i] === 2 || answers[i] === 3)) return fail('invalid');
  }
  // 重複なし
  var seen = {};
  for (var j = 0; j < qids.length; j++) {
    if (!qids[j] || seen[qids[j]]) return fail('invalid');
    seen[qids[j]] = true;
  }

  // qids が「問題」シートで approved・source_url あり・同じ級か確認し、採点し直す
  var qmap = loadQuestionMap();
  var score = 0;
  for (var k = 0; k < qids.length; k++) {
    var q = qmap[qids[k]];
    if (!q) return fail('invalid');
    if (q.status !== 'approved') return fail('invalid');
    if (!q.source_url) return fail('invalid');
    if (q.level !== level) return fail('invalid');
    if (q.answer === answers[k]) score++;
  }
  if (score < PASS_MARK[level]) {
    return { ok: false, reason: 'fail', message: MESSAGES.fail, score: score };
  }

  // 名前の検査
  var nameCheck = checkName(rawName);
  if (!nameCheck.ok) return fail(nameCheck.reason);
  var name = nameCheck.name;

  // ここから書き込み。排他する
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) {
    return fail('busy');
  }
  try {
    var sheet = getSheet(SHEET.ROSTER);
    var rows = getDataRows(sheet); // 見出し行を除いた全行
    var key = normalizeKey(name);
    var today = formatDate(new Date(), 'yyyy-MM-dd');

    var sameNameCount = 0;
    var maxNumber = 0;
    var displayNames = {};
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var rowName = String(row[COL.NAME - 1] || '');
      var rowDisplay = String(row[COL.DISPLAY - 1] || '');
      var rowLevel = Number(row[COL.LEVEL - 1]);
      var rowNumber = Number(row[COL.NUMBER - 1]) || 0;
      if (rowNumber > maxNumber) maxNumber = rowNumber;
      if (rowDisplay) displayNames[normalizeKey(rowDisplay)] = true;
      if (normalizeKey(rowName) === key) {
        sameNameCount++;
        // 同じ名前・同じ級は日本時間で1日1回まで（非表示の行も数える）
        if (rowLevel === level && dateOf(row[COL.DATETIME - 1]) === today) {
          return fail('daily_limit');
        }
      }
    }

    // 表示名：同じ名前がすでにあれば name_2, name_3 …（12文字を超えてもよい）
    var displayName = name;
    if (sameNameCount > 0) {
      var n = sameNameCount + 1;
      displayName = name + '_' + n;
      while (displayNames[normalizeKey(displayName)]) {
        n++;
        displayName = name + '_' + n;
      }
    } else if (displayNames[key]) {
      // 誰かが「ゆうき_2」のような名前を直接使っていた場合の衝突回避
      var m = 2;
      displayName = name + '_' + m;
      while (displayNames[normalizeKey(displayName)]) {
        m++;
        displayName = name + '_' + m;
      }
    }

    var number = maxNumber + 1;
    var title = TITLES[level];
    var nowIso = formatDate(new Date(), "yyyy-MM-dd'T'HH:mm:ssXXX");

    sheet.appendRow([nowIso, level, title, name, displayName, number, score, true]);
    SpreadsheetApp.flush();
    clearListCache();

    return { ok: true, title: title, number: number, display_name: displayName, score: score };
  } finally {
    lock.releaseLock();
  }
}

function fail(reason) {
  return { ok: false, reason: reason, message: MESSAGES[reason] || MESSAGES.invalid };
}

/** 「問題」シートを id → {level, answer, status, source_url} の辞書にする */
function loadQuestionMap() {
  var sheet = getSheet(SHEET.QUESTIONS);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return {};
  var header = values[0].map(function (h) { return String(h).trim(); });
  var idx = {};
  header.forEach(function (h, i) { idx[h] = i; });
  var need = ['id', 'level', 'answer', 'status', 'source_url'];
  for (var i = 0; i < need.length; i++) {
    if (idx[need[i]] === undefined) return {};
  }
  var map = {};
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var id = String(row[idx.id] || '').trim();
    if (!id) continue;
    map[id] = {
      level: Number(row[idx.level]),
      answer: Number(row[idx.answer]),
      status: String(row[idx.status] || '').trim().toLowerCase(),
      source_url: String(row[idx.source_url] || '').trim()
    };
  }
  return map;
}

// ======================================================================
// 名前の検査
// ======================================================================

/**
 * 戻り値：{ ok:true, name:<整えた名前> } または { ok:false, reason:'name_empty'|'name_long'|'name_ng' }
 */
function checkName(raw) {
  if (typeof raw !== 'string') return { ok: false, reason: 'name_empty' };
  // 前後の空白（全角スペース含む）を除く
  var name = raw.replace(/^[\s　]+|[\s　]+$/g, '');
  if (name === '') return { ok: false, reason: 'name_empty' };

  // 文字数（サロゲートペアを1文字として数える）
  var len = Array.from(name).length;
  if (len > NAME_MAX) return { ok: false, reason: 'name_long' };

  // 改行・制御文字
  if (/[\r\n\t\u0000-\u001F\u007F]/.test(name)) return { ok: false, reason: 'name_ng' };
  // HTML
  if (/[<>]/.test(name)) return { ok: false, reason: 'name_ng' };

  // 全角→半角などに寄せたうえで URL・@・電話番号を調べる
  var nfkc = name.normalize('NFKC').toLowerCase();
  if (nfkc.indexOf('@') !== -1 || name.indexOf('＠') !== -1) return { ok: false, reason: 'name_ng' };
  if (/https?:\/\/|ftp:\/\/|www\./.test(nfkc)) return { ok: false, reason: 'name_ng' };
  if (/[a-z0-9-]+\.(com|net|org|jp|info|biz|xyz|co|io|me|tv|cc|link|site|online|shop|app|dev|tokyo|club|work|page|blog|live|store|tech|pro|top|in|us|uk|cn|kr|ru|de|fr|gl|ly|to)(\b|$|\/)/.test(nfkc)) {
    return { ok: false, reason: 'name_ng' };
  }
  // 電話番号っぽい数字列：ハイフン・空白・括弧・ドットを除いて数字が10桁以上連続
  var digitsOnly = nfkc.replace(/[\s\-‐‑‒–—―ー()（）.．・]/g, '');
  if (/\d{10,}/.test(digitsOnly)) return { ok: false, reason: 'name_ng' };

  // NGワード（部分一致）
  if (hitsNgWord(name)) return { ok: false, reason: 'name_ng' };

  return { ok: true, name: name };
}

/** NGワード表に部分一致するか */
function hitsNgWord(name) {
  var target = normalizeForNg(name);
  if (!target) return false;
  var words = loadNgWords();
  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    if (w && target.indexOf(w) !== -1) return true;
  }
  return false;
}

function loadNgWords() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('ngwords_v1');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 作り直す */ }
  }
  var sheet = getSheet(SHEET.NG);
  var last = sheet.getLastRow();
  var words = [];
  if (last >= 1) {
    var values = sheet.getRange(1, 1, last, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      var w = normalizeForNg(String(values[i][0] || ''));
      if (w && w !== 'word') words.push(w);
    }
  }
  try { cache.put('ngwords_v1', JSON.stringify(words), 600); } catch (e) { /* 大きすぎる等。無視 */ }
  return words;
}

/**
 * 同一人物かどうかの判定用の正規化：
 * NFKC（全角英数→半角など）→ 小文字 → カタカナ→ひらがな → 前後空白除去
 */
function normalizeKey(s) {
  var t = String(s || '').normalize('NFKC').toLowerCase();
  t = kataToHira(t);
  return t.replace(/^[\s　]+|[\s　]+$/g, '');
}

/**
 * NGワード照合用の正規化：normalizeKey に加えて、空白・区切り記号・長音を除く
 * （「ば・か」「バ カ」「ば～か」のような回避をある程度拾う）
 */
function normalizeForNg(s) {
  var t = normalizeKey(s);
  t = t.replace(/[\s　・。、．，\.,_\-‐‑‒–—―~〜～ー＊\*☆★♪♡♥○●◎□■◇◆△▲▽▼「」『』【】()（）\[\]{}!！?？'"`^|¦:;；：]/g, '');
  // 小書きの母音は取り除く（ばぁか→ばか）
  t = t.replace(/[ぁぃぅぇぉ]/g, '');
  return t;
}

function kataToHira(s) {
  return s.replace(/[ァ-ヶ]/g, function (ch) {
    return String.fromCharCode(ch.charCodeAt(0) - 0x60);
  });
}

// ======================================================================
// 2. 名簿表示（list）
// ======================================================================

function getListCached() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(LIST_CACHE_KEY);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 作り直す */ }
  }
  var result = buildList();
  try { cache.put(LIST_CACHE_KEY, JSON.stringify(result), LIST_CACHE_SEC); } catch (e) { /* 無視 */ }
  return result;
}

function clearListCache() {
  try { CacheService.getScriptCache().remove(LIST_CACHE_KEY); } catch (e) { /* 無視 */ }
}

function buildList() {
  var sheet = getSheet(SHEET.ROSTER);
  var rows = getDataRows(sheet);
  var levels = { '5': [], '4': [], '3': [], '2': [], '1': [] };
  var counts = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!isTrue(row[COL.VISIBLE - 1])) continue;
    var lv = String(Number(row[COL.LEVEL - 1]));
    if (!levels[lv]) continue;
    counts[lv]++;
    levels[lv].push({
      n: Number(row[COL.NUMBER - 1]) || 0,
      name: String(row[COL.DISPLAY - 1] || ''),
      d: dateOf(row[COL.DATETIME - 1])
    });
  }
  // 新しい順（受験番号の大きい順）に並べ、最大50件
  Object.keys(levels).forEach(function (lv) {
    levels[lv].sort(function (a, b) { return b.n - a.n; });
    levels[lv] = levels[lv].slice(0, LIST_PER_LEVEL);
  });

  return { ok: true, levels: levels, counts: counts, last_patrol: getOpsValue('last_patrol') || '' };
}

// ======================================================================
// 3. 問題の書き出し（export）
// ======================================================================

function exportQuestions() {
  var sheet = getSheet(SHEET.QUESTIONS);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return { ok: true, questions: [] };
  var header = values[0].map(function (h) { return String(h).trim(); });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = {};
    var empty = true;
    for (var c = 0; c < header.length; c++) {
      if (!header[c]) continue;
      var v = row[c];
      if (v instanceof Date) {
        v = formatDate(v, 'yyyy-MM-dd'); // 日付セルは日本時間の年月日にする
      }
      if (v !== '' && v !== null && v !== undefined) empty = false;
      obj[header[c]] = v;
    }
    if (!empty) out.push(obj);
  }
  return { ok: true, questions: out };
}

// ======================================================================
// 4. 巡回用（new_rows / hide / patrol_done）
// ======================================================================

function handleNewRows() {
  var names = [SHEET.ROSTER, SHEET.REPORTS, SHEET.SUBMISSIONS];
  var rows = {};
  var lastRows = {};
  for (var i = 0; i < names.length; i++) {
    var sname = names[i];
    var sheet = getSheetOrNull(sname);
    if (!sheet) { rows[sname] = []; lastRows[sname] = 0; continue; }
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var from = Number(getOpsValue('last_row_' + sname)) || 1; // 1 = 見出し行まで処理済み
    if (from < 1) from = 1;
    var list = [];
    if (lastRow > from && lastCol > 0) {
      var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
      var values = sheet.getRange(from + 1, 1, lastRow - from, lastCol).getValues();
      for (var r = 0; r < values.length; r++) {
        var obj = { row: from + 1 + r };
        var empty = true;
        for (var c = 0; c < lastCol; c++) {
          var key = header[c] || ('col' + (c + 1));
          var v = values[r][c];
          if (v instanceof Date) v = formatDate(v, "yyyy-MM-dd'T'HH:mm:ssXXX");
          if (v !== '' && v !== null && v !== undefined) empty = false;
          obj[key] = v;
        }
        if (!empty) list.push(obj);
      }
    }
    rows[sname] = list;
    lastRows[sname] = lastRow;
  }
  return { ok: true, rows: rows, last_rows: lastRows };
}

function handleHide(body) {
  if (!Array.isArray(body.rows)) return fail('invalid');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return fail('busy');
  try {
    var sheet = getSheet(SHEET.ROSTER);
    var lastRow = sheet.getLastRow();
    var hidden = [];
    var skipped = [];
    for (var i = 0; i < body.rows.length; i++) {
      var r = Number(body.rows[i]);
      if (!(r >= 2 && r <= lastRow && r === Math.floor(r))) { skipped.push(body.rows[i]); continue; }
      sheet.getRange(r, COL.VISIBLE).setValue(false);
      hidden.push(r);
    }
    SpreadsheetApp.flush();
    clearListCache();
    return { ok: true, hidden: hidden, skipped: skipped };
  } finally {
    lock.releaseLock();
  }
}

function handlePatrolDone(body) {
  var lastRows = body.last_rows || {};
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return fail('busy');
  try {
    var names = [SHEET.ROSTER, SHEET.REPORTS, SHEET.SUBMISSIONS];
    for (var i = 0; i < names.length; i++) {
      var v = lastRows[names[i]];
      if (v !== undefined && v !== null && v !== '') {
        var n = Number(v);
        if (n >= 1 && n === Math.floor(n)) setOpsValue('last_row_' + names[i], n);
      }
    }
    var now = formatDate(new Date(), "yyyy-MM-dd'T'HH:mm:ssXXX");
    setOpsValue('last_patrol', now);
    SpreadsheetApp.flush();
    clearListCache(); // last_patrol を list に反映させる
    return { ok: true, last_patrol: now };
  } finally {
    lock.releaseLock();
  }
}

// ======================================================================
// 合言葉
// ======================================================================

/**
 * スクリプトプロパティの合言葉と比べる。
 * 未設定なら常に拒否。長さが同じときだけ1文字ずつ比べる（長さが違えば即 false）。
 */
function checkToken(propName, given) {
  var expected = PropertiesService.getScriptProperties().getProperty(propName);
  if (!expected || typeof given !== 'string') return false;
  if (expected.length !== given.length) return false;
  var diff = 0;
  for (var i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  }
  return diff === 0;
}

// ======================================================================
// シート・運用の補助
// ======================================================================

function ss() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet(name) {
  var sheet = ss().getSheetByName(name);
  if (!sheet) throw new Error('シート「' + name + '」がありません。setup() を実行してください。');
  return sheet;
}

function getSheetOrNull(name) {
  return ss().getSheetByName(name);
}

/** 見出し行を除いた全行（2次元配列） */
function getDataRows(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(sheet.getLastColumn(), COL.VISIBLE);
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
}

function getOpsValue(key) {
  var sheet = getSheetOrNull(SHEET.OPS);
  if (!sheet) return '';
  var last = sheet.getLastRow();
  if (last < 1) return '';
  var values = sheet.getRange(1, 1, last, 2).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim() === key) {
      var v = values[i][1];
      if (v instanceof Date) return formatDate(v, "yyyy-MM-dd'T'HH:mm:ssXXX");
      return v;
    }
  }
  return '';
}

function setOpsValue(key, value) {
  var sheet = getSheetOrNull(SHEET.OPS);
  if (!sheet) {
    sheet = ss().insertSheet(SHEET.OPS);
    sheet.appendRow(HEADERS[SHEET.OPS]);
  }
  var last = sheet.getLastRow();
  if (last >= 1) {
    var keys = sheet.getRange(1, 1, last, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).trim() === key) {
        sheet.getRange(i + 1, 2).setValue(value);
        return;
      }
    }
  }
  sheet.appendRow([key, value]);
}

function isTrue(v) {
  if (v === true) return true;
  return String(v).trim().toUpperCase() === 'TRUE';
}

function formatDate(d, pattern) {
  return Utilities.formatDate(d, TZ, pattern);
}

/** セルの値（Date か ISO 文字列）から日本時間の yyyy-MM-dd を取り出す */
function dateOf(v) {
  if (v instanceof Date) return formatDate(v, 'yyyy-MM-dd');
  var s = String(v || '');
  var m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  var d = new Date(s);
  if (!isNaN(d.getTime())) return formatDate(d, 'yyyy-MM-dd');
  return '';
}

// ======================================================================
// 初回セットアップ（エディタから手で実行する）
// ======================================================================

/**
 * 必要なシートと見出し行、運用シートの初期キー、NGワードの初期値を作る。
 * すでにあるシート・行は壊さない（足りないものだけ足す）。何度実行しても安全。
 */
function setup() {
  var book = ss();
  try { book.setSpreadsheetTimeZone(TZ); } catch (e) { /* 権限等。無視 */ }

  // 見出し付きのシート
  [SHEET.QUESTIONS, SHEET.ROSTER, SHEET.NG, SHEET.OPS].forEach(function (name) {
    var sheet = book.getSheetByName(name);
    if (!sheet) {
      sheet = book.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS[name]);
      sheet.setFrozenRows(1);
    }
  });

  // 通報・投稿はフォームの回答先。なければ空で作る（フォームを紐づけたら名前を合わせる）
  [SHEET.REPORTS, SHEET.SUBMISSIONS].forEach(function (name) {
    if (!book.getSheetByName(name)) book.insertSheet(name);
  });

  // 運用シートの初期キー
  var ops = book.getSheetByName(SHEET.OPS);
  var existing = {};
  var last = ops.getLastRow();
  if (last >= 1) {
    ops.getRange(1, 1, last, 1).getValues().forEach(function (r) { existing[String(r[0]).trim()] = true; });
  }
  OPS_KEYS.forEach(function (key) {
    if (!existing[key]) {
      var init = (key === 'last_patrol') ? '' : 1; // 1 = 見出し行まで処理済み
      ops.appendRow([key, init]);
    }
  });

  // NGワードの初期値（空のときだけ入れる。すでに語があれば足りない語だけ足す）
  var ng = book.getSheetByName(SHEET.NG);
  var have = {};
  var ngLast = ng.getLastRow();
  if (ngLast >= 1) {
    ng.getRange(1, 1, ngLast, 1).getValues().forEach(function (r) { have[normalizeForNg(String(r[0]))] = true; });
  }
  var toAdd = [];
  NG_WORDS_INITIAL.forEach(function (w) {
    if (!have[normalizeForNg(w)]) { toAdd.push([w]); have[normalizeForNg(w)] = true; }
  });
  if (toAdd.length) {
    ng.getRange(ng.getLastRow() + 1, 1, toAdd.length, 1).setValues(toAdd);
  }

  // 名簿の datetime 列は文字列のまま保存する（Sheets が勝手に日付に変換しないように）
  var roster = book.getSheetByName(SHEET.ROSTER);
  try { roster.getRange(1, COL.DATETIME, roster.getMaxRows(), 1).setNumberFormat('@'); } catch (e) { /* 無視 */ }
  // visible 列はチェックボックスにして見やすくする（任意）
  try {
    roster.getRange(2, COL.VISIBLE, Math.max(roster.getMaxRows() - 1, 1), 1).insertCheckboxes();
  } catch (e) { /* 無視 */ }

  // 「初期シート1」が空のまま残っていれば消す
  var first = book.getSheetByName('シート1') || book.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && book.getSheets().length > 1) {
    try { book.deleteSheet(first); } catch (e) { /* 無視 */ }
  }

  // キャッシュを掃除
  clearListCache();
  try { CacheService.getScriptCache().remove('ngwords_v1'); } catch (e) { /* 無視 */ }

  Logger.log('setup 完了。次はスクリプトプロパティに EXPORT_TOKEN と ADMIN_TOKEN を入れてください。');
}

/**
 * 名前検査の動作確認（エディタから実行してログを見る）。Google には何も書かない。
 */
function selfTestNames() {
  var cases = [
    'ゆうき', '  ゆうき  ', '', 'あいうえおかきくけこさしす', 'ゆう\nき', 'http://x.com', 'www.abc',
    'yuki.com', 'a@b', 'ゆうき＠', '090-1234-5678', '０９０１２３４５６７８', '<b>x</b>', 'ば・か', 'バカ', 'ﾊﾞｶ',
    '🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎', '🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎🍎'
  ];
  cases.forEach(function (c) {
    var r = checkName(c);
    Logger.log(JSON.stringify(c) + ' → ' + JSON.stringify(r));
  });
}
