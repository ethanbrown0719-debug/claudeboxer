# List every file the game downloads before the first screen, with its size, so the loading bar shows real progress.
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = os.path.join(R, 'assets')
LATER = {'snd/talk.mp3', 'snd/win.mp3', 'snd/lose.mp3'}   # fetched in the background
L = []
for d in ('geo', 'skin', 'tex', 'snd'):
    for f in sorted(os.listdir(os.path.join(A, d))):
        p = f'{d}/{f}'
        if p not in LATER: L.append((p, os.path.getsize(os.path.join(A, p))))
open(os.path.join(R, 'src', 'files.js'), 'w').write('// Files loaded before the first screen: [path, bytes]. Written by tools/manifest.py.\nexport const FILES = [\n' + ''.join(f"  ['{p}', {n}],\n" for p, n in L) + '];\n')
print(len(L), 'files', sum(n for _, n in L), 'bytes')
