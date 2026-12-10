"""材料表の「引用」が、保存した資料の中に本当にあるかを機械で照合する。
使い方: py -I ops/tools/verify_quotes.py <材料TSV>... --out <結果TSV>
材料TSVの列: fact_id, theme, fact, quote, doc_title, page, source_url, text_file
- 空白・改行・全角半角の違いは無視して照合
- 資料の1行目の URL と source_url が一致するかも見る
- PDF なら引用が載っているページ（PDFの何枚目か）を報告
"""
import sys, csv, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def norm(s):
    s = unicodedata.normalize("NFKC", s)
    return re.sub(r"[\s・,，、。．.「」『』()（）]", "", s)


def main():
    args = sys.argv[1:]
    out = args[args.index("--out") + 1]
    files = [a for a in args if a not in ("--out", out)]
    cache, rows = {}, []
    for fn in files:
        with open(fn, encoding="utf-8") as f:
            for r in csv.DictReader(f, delimiter="\t"):
                rows.append(r)
    ok = 0
    for r in rows:
        tf = os.path.join(ROOT, "materials", "text", os.path.basename(r.get("text_file", "").strip()))
        res = ""
        if not os.path.isfile(tf):
            res = "NG:資料ファイルなし"
        else:
            if tf not in cache:
                with open(tf, encoding="utf-8") as f:
                    t = f.read()
                url, body = t.split("\n", 1)
                pages = re.split(r"=== p\.(\d+) ===", body)
                cache[tf] = (url.strip(), body, pages)
            url, body, pages = cache[tf]
            q = norm(r.get("quote", ""))
            if len(q) < 6:
                res = "NG:引用が短すぎる"
            elif url != r.get("source_url", "").strip():
                res = "NG:URL不一致"
            elif q not in norm(body):
                res = "NG:引用が資料にない"
            else:
                hit = ""
                for i in range(1, len(pages) - 1, 2):
                    if q in norm(pages[i + 1]):
                        hit = f"PDF{pages[i]}枚目"; break
                res = "OK" + (f"（{hit}）" if hit else "")
                ok += 1
        r["check"] = res
    cols = list(rows[0].keys()) if rows else []
    with open(out, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, delimiter="\t", extrasaction="ignore")
        w.writeheader(); w.writerows(rows)
    print(f"照合 {len(rows)}件／OK {ok}件／NG {len(rows)-ok}件 → {out}")


if __name__ == "__main__":
    main()
