# 手で確かめるときの確認項目（GAS）

デプロイ後に、ブラウザやサイトの画面から確かめる項目です。
POST の送り方：サイトの画面から操作するのがいちばん簡単。コードが分かる人は、
`Content-Type: text/plain;charset=utf-8` で JSON 文字列を WEB_APP_URL に POST する。

前提：「問題」シートに、各級 10 問以上の `status=approved` で `source_url` の入った問題がある。
以下の `3-001` などは実際の id に置き換える。

| # | 確認すること | 送るもの（要点） | 期待する結果 |
|---|---|---|---|
| 1 | 正常登録 | level=3、approved の 3 級 10 問、正解 8 問、name「ゆうき」 | `ok:true`, `title:"3きゅうくみん"`, `number:1`（初回）, `display_name:"ゆうき"`, `score:8`。「名簿」に 1 行増え、visible=TRUE。datetime が日本時間 |
| 2 | 名簿表示 | GET `?list=1` | `levels.3` に `{n:1,name:"ゆうき",d:"今日"}`、`counts.3` が 1。登録直後は反映（キャッシュ削除）。それ以外は最長 300 秒遅れ |
| 3 | 不合格（採点し直し） | 正解 6 問だけで送る（サイトが「合格」と言っていても） | `ok:false, reason:"fail"`。名簿は増えない |
| 4 | 1 級は全問 | level=1 で 9 問正解 | `reason:"fail"`。10 問正解なら `title:"いっきゅうくみん"` |
| 5 | 級が違う問題 | level=3 に 4 級の id を 1 つ混ぜる | `reason:"invalid"` |
| 6 | draft の問題 | status=draft の id を混ぜる | `reason:"invalid"` |
| 7 | 出典なし | source_url が空の approved の id を混ぜる | `reason:"invalid"` |
| 8 | 重複 id・件数 | 同じ id を 2 回入れる／9 件だけ送る／answers に 4 を入れる | いずれも `reason:"invalid"` |
| 9 | 名前が空 | name が `""` や空白だけ | `reason:"name_empty"` |
| 10 | 名前が長い | 13 文字（絵文字 13 個でも） | `reason:"name_long"`。絵文字 12 個は通る |
| 11 | 前後の空白 | `"　ゆうき　"`（全角空白） | 「ゆうき」として扱われる（同じ名前判定にも使う） |
| 12 | NG：改行 | name に改行を含む | `reason:"name_ng"` |
| 13 | NG：URL | `http://x.jp`、`www.abc`、`yuki.com` | `reason:"name_ng"` |
| 14 | NG：@ | `a@b`、`ゆうき＠` | `reason:"name_ng"` |
| 15 | NG：電話番号 | `０９０１２３４５６７８`（全角）、`03-1234-5678`、`090 1234 5678` | `reason:"name_ng"` |
| 16 | NG：HTML | `<b>x</b>` | `reason:"name_ng"` |
| 17 | NG ワード | `バカ`、`ﾊﾞｶ`（半角カナ）、`ば・か`、`ばぁか`、`fucker` | `reason:"name_ng"`（全角半角・カタカナ・区切り記号・小書き文字をそろえて部分一致） |
| 18 | NG ワードの誤爆なし | `ちびまるこ`、`はげまし`、`たべた`、`おしえて`、`こんどう` | 通る |
| 19 | NG ワードの追加 | 「NGワード」シートに語を足す → 10 分以内（キャッシュ 600 秒）に反映 | その語を含む名前が `name_ng` に |
| 20 | 表示名の連番 | 「ゆうき」が登録済みの状態で、別の級で「ゆうき」 | `display_name:"ゆうき_2"`。3 人目は `ゆうき_3` |
| 21 | 連番の見分け | 「ユウキ」「Ｙuki」など表記ゆれ | カタカナ・全角英数は同じ名前とみなして `_2` になる（ひらがな／カタカナ、全角／半角は同一視） |
| 22 | 連番と 12 文字 | 12 文字の名前で 2 人目 | `display_name` が 14 文字になるが登録できる |
| 23 | 連番の衝突回避 | 先に誰かが name「ゆうき_2」で登録 → その後「ゆうき」が 2 人目 | 「ゆうき_3」のように、すでに使われている表示名は飛ばす |
| 24 | 1 日 1 回 | 同じ名前・同じ級を同じ日（日本時間）に 2 回 | 2 回目は `reason:"daily_limit"`。別の級なら通る。翌日 0 時（日本時間）以降なら通る |
| 25 | 非表示でも 1 日 1 回 | 当日の行を visible=FALSE にしてから同じ名前・同じ級 | `daily_limit`（非表示の行も数える） |
| 26 | 受験番号 | 3 人登録 → 2 人目の行を手で消した（やってはいけないが）状態で 4 人目 | number は「最大値 +1」。欠番は再利用しない |
| 27 | ハニーポット | `hp:"abc"` を付けて送る（内容は正しくても） | `ok:true, number:0` の偽の成功。名簿は増えない。キャッシュも消えない |
| 28 | 合言葉違い（export） | GET `?export=1&token=xxx` | `{"ok":false}`（message なし） |
| 29 | 合言葉正しい（export） | GET `?export=1&token=<EXPORT_TOKEN>` | `ok:true, questions:[…]`。draft・retired も全部入る（絞り込みはビルド側）。verified_on が `2026-10-25` 形式 |
| 30 | 合言葉未設定 | スクリプトプロパティを一時的に消す | export・巡回ともすべて拒否。名簿登録・list は動く |
| 31 | 合言葉違い（巡回） | `action:"new_rows"`, `admin_token:"xxx"` | `ok:false, reason:"forbidden"` |
| 32 | new_rows | 正しい `admin_token` | `rows.名簿` に前回 last_row 以降の行（`row` に行番号、列名がキー）、`last_rows` に各シートの現在の最終行 |
| 33 | hide | `rows:[2]` | 名簿 2 行目の visible が FALSE。`?list=1` から消える（即時）。行は残る |
| 34 | hide の範囲外 | `rows:[1, 99999]` | `hidden:[]`, `skipped:[1,99999]`。見出し行は触らない |
| 35 | patrol_done | `last_rows:{"名簿":5,"通報":1,"投稿":1}` | 「運用」の last_row_名簿 が 5、last_patrol が今の日本時間（`+09:00`）。`?list=1` の `last_patrol` も更新 |
| 36 | 次の new_rows | 35 のあと | 名簿 6 行目以降だけが返る |
| 37 | 壊れた JSON | `{abc` を POST | `ok:false, reason:"invalid"` |
| 38 | 知らない action | `action:"delete_all"` | `ok:false, reason:"invalid"` |
| 39 | 同時押し | 2 つの端末で同時に登録 | 両方 `ok:true` で number が別々（ロックで排他）。混んでいれば `reason:"busy"` |
| 40 | 個人情報を取らない | 「名簿」シートの列 | datetime, level, title, name, display_name, number, score, visible の 8 列のみ。IP・端末の列がない |

## エディタからの簡易確認
- Apps Script のエディタで `selfTestNames` を選んで実行 → 実行ログに、名前検査の代表例の結果が並ぶ。
  Google には何も書かない。
