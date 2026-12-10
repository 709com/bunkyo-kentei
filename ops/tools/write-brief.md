# 作問の指示（共通・材料先行方式）

あなたは「文京区民検定」の作問担当です。まず `.claude/agents/question-miner.md`（作問担当の定義）を読み、その書き方・品質のルールに従ってください。ただし手順は、下の「材料先行方式」が定義より優先します。

## 材料先行方式
- 材料は指定の `ops/materials/batch-*.tsv`。列 fact_id, theme, fact, quote, doc_title, page, source_url, text_file, alloc_reason。quote は資料の原文で、プログラムが「保存した資料に一字一句ある」ことを確認済み
- 資料の本文は `ops/materials/text/<text_file>`（1行目がURL）。**Web で資料を探したり開き直したりしない**。必要なら保存済みテキストを Grep・Read で読む（改行で文が切れているので、見つからないときは短い語で探す）
- 正解と誤答の数字・名称は、すべて保存済みテキストか常識で確かめられるものだけを使う。fact 欄は別のAIの要約で、まちがいがありうる。**quote と本文で確かめてから使う**
- 1つの材料からは1問だけ。材料が問題にならなければ捨ててよい（memo に理由を書かずに飛ばしてよい）
- 既存の問題との重複は、材料の振り分けの段階で確認済み。ただし、同じバッチ内で同じ事実を2回問わないこと。解説で別の問題の答えを明かさないこと
- 時点が変わる事実は問題文に時点を入れ freshness=yearly、変わらないものは fixed

## 書き方（定義の要点）
- 問題文・選択肢・解説は漢字＋ルビ記法 `漢字[よみ]`（漢字のかたまりには必ず [よみ]）。選択肢はルビを除いて18字以内
- 解説は1〜2文で「なぜそうなのか」
- 正解の位置（1・2・3）が偏らないように散らす
- 選挙・投票・政党・区長や区議個人・私人は題材にしない。「トリビア」の語を使わない
- 伝承は「〜と伝わる」

## 出力
指定のファイルに TSV（タブ区切り・UTF-8・1行目は見出し）：
`id	level	genre	question	choice1	choice2	choice3	answer	explanation	source_url	source_note	verified_on	freshness	status	memo`
- genre は 区政／歴史／まち／くらし のどれか
- status は draft、verified_on は 2026-10-27
- source_url は材料の source_url をそのまま。source_note は資料名＋該当箇所
- memo には「材料 <fact_id>」と、仕組み・理由を問う問題なら「仕組み・理由」
最後に、作った件数、仕組み・理由の問題の数、捨てた材料の数を日本語で短く報告。
