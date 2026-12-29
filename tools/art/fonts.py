# cut the typefaces down to the letters the game uses and pack them as woff2
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import subprocess
U='U+0020-007E,U+00A0,U+00B7,U+00C0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+2190-2193,U+00BD,U+2191'
for f in ('Anton-Regular','BarlowCondensed-Medium','BarlowCondensed-SemiBold','BarlowCondensed-Bold'):
    subprocess.run(['pyftsubset',f'{where.WORK}/dl/fonts/{f}.ttf','--unicodes='+U,'--flavor=woff2','--layout-features=*',f'--output-file={where.ROOT}/assets/font/{f}.woff2'],check=True)
