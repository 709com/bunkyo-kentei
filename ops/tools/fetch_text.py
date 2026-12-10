"""資料を保存して文字だけ取り出す。
使い方: py -I ops/tools/fetch_text.py <URL> <名前(英数字とハイフン)>
- 公的機関のドメインだけ受け付ける
- PDF は 1ページごとに「=== p.N ===」の区切りを入れる（N は PDF の何枚目か）
- 保存先: ops/materials/text/<名前>.txt（1行目に URL）
"""
import sys, re, os, html, urllib.request, urllib.parse

ALLOW = ("city.bunkyo.lg.jp", "metro.tokyo.lg.jp", "tokyo.lg.jp", "go.jp",
         "tokyo23city.or.jp", "bunkyo-kugikai.jp", "gikai.city.bunkyo.lg.jp",
         "kensakusystem.jp", "ssp.kaigiroku.net", "u-tokyo.ac.jp",
         "moriogai-kinenkan.jp", "tokyo-park.or.jp", "bunkyo-tky.ed.jp")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "materials", "text")


def main():
    url, name = sys.argv[1], sys.argv[2]
    if not re.fullmatch(r"[A-Za-z0-9\-]{1,60}", name):
        sys.exit("名前は英数字とハイフンだけ")
    host = urllib.parse.urlparse(url).hostname or ""
    if not url.startswith("https://") or not any(host == d or host.endswith("." + d) for d in ALLOW):
        sys.exit(f"対象外のアドレス: {host}")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (bunkyo-kentei research)"})
    data = urllib.request.urlopen(req, timeout=60).read()
    if data[:5] == b"%PDF-":
        import pymupdf
        doc = pymupdf.open(stream=data, filetype="pdf")
        parts = [f"=== p.{i+1} ===\n" + p.get_text() for i, p in enumerate(doc)]
        text = "\n".join(parts)
    else:
        raw = None
        for enc in ("utf-8", "cp932", "euc-jp"):
            try:
                raw = data.decode(enc); break
            except UnicodeDecodeError:
                pass
        raw = raw or data.decode("utf-8", "replace")
        raw = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
        raw = re.sub(r"(?i)<br\s*/?>|</(p|div|li|tr|h\d|td|th|dd|dt)>", "\n", raw)
        text = html.unescape(re.sub(r"<[^>]+>", " ", raw))
        text = re.sub(r"[ \t　]+", " ", text)
        text = re.sub(r"\n\s*\n+", "\n", text)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(url + "\n" + text)
    print(f"保存: {path}（{len(text)}文字）")


if __name__ == "__main__":
    main()
