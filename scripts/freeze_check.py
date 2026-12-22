"""freeze.json の停止期間中なら終了コード 1 を返す（自動ビルドを止めるため）。"""
import datetime
import json
import sys
from pathlib import Path

today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()
try:
    data = json.loads((Path(__file__).resolve().parent.parent / "freeze.json").read_text(encoding="utf-8"))
    periods = [(p["from"], p["to"]) for p in data.get("periods", [])]
except Exception as e:  # 読めないときは安全側（止める）。理由を出して気づけるようにする
    print(f"freeze.json を読めないので更新しません（理由：{type(e).__name__}: {e}）")
    sys.exit(1)
for f, t in periods:
    if f <= today <= t:
        print(f"{today} は停止期間（{f}〜{t}）なので更新しません")
        sys.exit(1)
print(f"{today} は停止期間ではありません")
