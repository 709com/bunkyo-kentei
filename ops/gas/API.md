# サイト ⇔ GAS の約束（API）

GAS は「ウェブアプリ」として公開（実行：自分／アクセス：全員）。URL を `WEB_APP_URL` と呼ぶ。
ブラウザからの POST は CORS の事前確認を避けるため `Content-Type: text/plain;charset=utf-8` で JSON 文字列を送る。
返却はすべて JSON（ContentService, MimeType.JSON）。

## スプレッドシートのシート
- 「問題」：設計書第3章の列（id, level, genre, question, choice1, choice2, choice3, answer, explanation, source_url, source_note, verified_on, freshness, status, memo）
- 「名簿」：datetime, level, title, name, display_name, number, score, visible（TRUE/FALSE）
- 「NGワード」：A列に1語ずつ
- 「通報」「投稿」：Googleフォームの回答先（列はフォーム任せ）
- 「運用」：key / value の2列。`last_patrol`（最終巡回日時 ISO）、`last_row_名簿`、`last_row_通報`、`last_row_投稿`（前回巡回で処理した最終行番号）

## スクリプトプロパティ（合言葉。コードに書かない）
- `EXPORT_TOKEN`：Actions が問題を受け取るための合言葉
- `ADMIN_TOKEN`：巡回タスク用の合言葉

## 1. 名簿登録（POST）
送信：
```json
{ "action":"register", "level":3, "qids":["3-001",…10件], "answers":[1,3,2,…10件], "name":"ゆうき", "hp":"" }
```
- answers は「問題シートの choice 番号（1〜3）」で送る（サイトはシャッフル後の位置を元の番号に戻して送る）
- 他のキーは無視
処理：設計書第5章の 1〜8 のとおり。
返却（成功）：
```json
{ "ok":true, "title":"3きゅうくみん", "number":234, "display_name":"ゆうき_2", "score":8 }
```
返却（失敗）：`{ "ok":false, "reason":"<code>", "message":"<ひらがなの説明>" }`
reason：`invalid`（形式不正）/ `fail`（不合格。採点し直した結果）/ `name_empty` / `name_long` / `name_ng`（URL・@・電話番号・改行・NGワード）/ `daily_limit`（同じ name・同じ級は1日1回）/ `busy`（ロック取得失敗）
- ハニーポット `hp` が空でない：`{ "ok":true, "title":"…", "number":0, "display_name":"…" }` のような偽の成功を返し、何も書かない

## 2. 名簿表示（GET `?list=1`）
返却：
```json
{ "ok":true,
  "levels": { "5":[{"n":234,"name":"ゆうき_2","d":"2026-11-03"} …最大50件、新しい順], "4":[…], "3":[…], "2":[…], "1":[…] },
  "counts": { "5":120, "4":80, "3":40, "2":10, "1":0 },
  "last_patrol":"2026-11-03T03:00:12+09:00" }
```
- visible=TRUE の行だけ。name ではなく display_name を返す
- CacheService で 300 秒キャッシュ。登録・非表示のときはキャッシュを消す

## 3. 問題の書き出し（GET `?export=1&token=EXPORT_TOKEN`）
- 合言葉が違えば `{ "ok":false }`
- 「問題」シートの全行を、列名をキーにしたオブジェクトの配列で返す：`{ "ok":true, "questions":[{…}, …] }`
- 絞り込み（approved・source_url 必須）はビルド側でも行う

## 4. 巡回用（POST、`admin_token` 必須）
- `{ "action":"new_rows", "admin_token":"…" }` → 前回巡回以降の新規行を返す：`{ "ok":true, "rows": { "名簿":[{"row":12, …列}], "通報":[…], "投稿":[…] }, "last_rows": {"名簿":40, "通報":3, "投稿":1} }`
- `{ "action":"hide", "admin_token":"…", "rows":[12, 15] }` → 名簿の指定行の visible を FALSE に（削除はしない）
- `{ "action":"patrol_done", "admin_token":"…", "last_rows":{"名簿":40,"通報":3,"投稿":1} }` → 運用シートの last_row_* と last_patrol を更新
