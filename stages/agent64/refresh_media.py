# -*- coding: utf-8 -*-
"""video/ と slide/ に置かれたファイルを調べて data/media.json を書き直す。
使い方：このフォルダーで  python3 refresh_media.py
ファイルを置いたあと（または消したあと）に1回実行すると、画面の表示が切り替わる。"""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
ids = [a + n for a in "ABCDEFGH" for n in "12345678"]
out = {}
for i in ids:
    v = os.path.exists(os.path.join(here, 'video', i + '.mp4'))
    poster = os.path.exists(os.path.join(here, 'video', i + '-poster.jpg'))
    pdf = os.path.exists(os.path.join(here, 'slide', i + '.pdf'))
    n = 0
    while n < 12 and os.path.exists(os.path.join(here, 'slide', '%s-%02d.png' % (i, n + 1))):
        n += 1
    out[i] = {'video': v, 'poster': poster, 'pdf': pdf, 'slides': n}
json.dump({'note': 'refresh_media.py が作る一覧。手で書き換えない。', 'media': out}, open(os.path.join(here, 'data', 'media.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('media.json を更新しました：', ', '.join('%s(動画%s/スライド%d枚)' % (i, 'あり' if m['video'] else 'なし', m['slides']) for i, m in out.items() if m['video'] or m['slides'] or m['pdf']))
