"""freeze.json の停止期間中なら終了コード 1 を返す（自動ビルドを止めるため）。
freeze.json が読めない・形がおかしいときは 2 を返す（止めたうえで、失敗として気づけるようにする）。"""
import datetime
import json
import re
import sys
from pathlib import Path

today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()
try:
    data = json.loads((Path(__file__).resolve().parent.parent / "freeze.json").read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("periods"), list):
        raise ValueError("periods の一覧がありません")
    periods = []
    for p in data["periods"]:
        f, t = p["from"], p["to"]
        if not (isinstance(f, str) and isinstance(t, str)):
            raise ValueError("from・to は YYYY-MM-DD の文字で書いてください")
        if not (re.fullmatch(r"\d{4}-\d{2}-\d{2}", f) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", t)):
            raise ValueError("from・to は YYYY-MM-DD の形で書いてください")
        if datetime.date.fromisoformat(f) > datetime.date.fromisoformat(t):
            raise ValueError(f"from（{f}）が to（{t}）より後です")
        periods.append((f, t))
except Exception as e:  # 読めないときは安全側（止める）。理由を出して気づけるようにする
    print(f"freeze.json を読めないので更新しません（理由：{type(e).__name__}: {e}）")
    sys.exit(2)
for f, t in periods:
    if f <= today <= t:
        print(f"{today} は停止期間（{f}〜{t}）なので更新しません")
        sys.exit(1)
print(f"{today} は停止期間ではありません")
