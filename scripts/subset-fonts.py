"""把网站用到的字符从开源字体里裁出来，生成本地托管的 woff2。

内容改了、出现新字后重新运行（先 npm run dev，再）：
  npm run font:chars
  python scripts/subset-fonts.py <字体源文件目录>
源文件目录里需要有（都可以从 github.com/google/fonts 下载，SIL OFL 许可）：
  NotoSerifSC[wght].ttf、InstrumentSerif-Italic.ttf、JetBrainsMono[wght].ttf
缺哪个源文件，就跳过用它生成的那几个字体。

生成两套：
  kandao-song.woff2  首页 / 作品 / 房间 / 推门之后的标题宋体，保留 200–900 整条字重轴。
                     只装实际用它显示的字（scripts/song-chars.txt，由 npm run font:chars 用浏览器找出来）
                     和四个页面脚本里的字（脚本会往标题里填字，比如首页那句会换的话）。
  kandao-serif.woff2、instrument-serif-italic.woff2、jetbrains-mono.woff2  简历 / 404 / 博客（assets/css/site.css）
"""
import html
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

root = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1])
out = root / 'assets' / 'fonts'
out.mkdir(parents=True, exist_ok=True)

BASIC = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.,:;!?…—–-·/()[]{}「」『』，。：；！？、（）《》“”‘’'


def printable(chars):
    return sorted(ord(c) for c in set(chars) | set(BASIC) if c.isprintable())


def code_of(script):
    """脚本去掉整行注释后的内容：注释里的字不会显示出来，不用装进字体。"""
    lines = (root / script).read_text(encoding='utf-8').split('\n')
    return '\n'.join(line for line in lines if not line.lstrip().startswith(('//', '*', '/*')))


def chars_of(pages, scripts):
    """页面里的文字（去掉标签）加上脚本里的字：脚本里拼出来的话也要有字。"""
    text = ''.join((root / p).read_text(encoding='utf-8') for p in pages)
    text = html.unescape(re.sub(r'<[^>]+>', ' ', text))
    return printable(text + ''.join(code_of(s) for s in scripts))


def build(name, file, unicodes, axes=None):
    if not (src / file).exists():
        print(f'{name}: 源文件目录里没有 {file}，跳过（保留现有文件）')
        return
    font = TTFont(src / file, lazy=False)
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    path = out / name
    font.flavor = 'woff2'
    font.save(path)
    print(f'{name}: {len(unicodes)} 个字符, {path.stat().st_size // 1024} KB')


# 新版四页：标题宋体，字重从 200 到 900 都会用到，整条轴保留
song = printable(
    (root / 'scripts' / 'song-chars.txt').read_text(encoding='utf-8')
    + ''.join(code_of(f'assets/js/{name}.js') for name in ('home', 'work', 'room', 'dorm'))
)
build('kandao-song.woff2', 'NotoSerifSC[wght].ttf', song)

# 简历 / 404 / 博客：旧样式的三款字体
codes = chars_of(['resume.html', '404.html', 'blog/index.html'], ['assets/js/site.js'])
build('kandao-serif.woff2', 'NotoSerifSC[wght].ttf', codes, {'wght': (500, 900)})
latin = [c for c in codes if c < 0x2500] + [0x2588, 0x258C, 0x2713, 0x25CF, 0x251C, 0x2514, 0x2733]
build('instrument-serif-italic.woff2', 'InstrumentSerif-Italic.ttf', [c for c in codes if c < 0x0250])
build('jetbrains-mono.woff2', 'JetBrainsMono[wght].ttf', latin, {'wght': (400, 700)})
