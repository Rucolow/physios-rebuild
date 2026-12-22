"""Generate the trainer UI font from the upstream Noto Sans JP variable font.
Usage: python scripts/subset-trainer-font.py path/to/NotoSansJP[wght].ttf
Requires fonttools 4.69.1 and brotli 1.2.0 or later. Source:
https://github.com/google/fonts/tree/main/ofl/notosansjp
Git blob cdd8f083c1f5928ff3361f8cda4d3fc9462cbe89. See src/styles/fonts/OFL.txt.
"""
import re
import sys
from pathlib import Path

from fontTools import subset

# Only static application labels. Never collect text from user records.
labels = ''.join(p.read_text(encoding='utf8') for p in Path('src').rglob('*.tsx'))
chars = set(re.findall(r'[\u3000-\u30ff\u4e00-\u9fff\uff01-\uffef]', labels))
chars.update(chr(x) for x in range(0x3000, 0x3100))
chars.update('ⅠⅡⅢⅣⅤ膝筋腱靭帯板裂損傷関節痛骨折往復持久捻挫股肩腰首背足肘腓腿伸屈')
chars.update('佐藤鈴木高橋田中伊渡辺山本小林加吉川太郎一郎大和花子清水井松村斎岡野山口上下')
subset.main([sys.argv[1], '--text=' + ''.join(sorted(chars)), '--flavor=woff2',
             '--output-file=src/styles/fonts/trainer-jp.woff2', '--no-recalc-timestamp'])
