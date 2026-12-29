// Plays the game on this computer: node tools/serve.mjs [port], then open the address it prints.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPE = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  jpg: 'image/jpeg',
  png: 'image/png',
  mp3: 'audio/mpeg',
  woff2: 'font/woff2',
};

export function serve(port = 0) {
  const server = http.createServer((req, res) => {
    let name;
    try {
      name = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      res.writeHead(400).end();
      return;
    }
    const file = path.join(ROOT, name.endsWith('/') ? `${name}index.html` : name);
    fs.stat(file, (err, st) => {
      if (!file.startsWith(ROOT + path.sep) || err || !st.isFile()) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        'content-type': TYPE[file.split('.').pop()] || 'application/octet-stream',
        'content-length': st.size,
        'cache-control': 'no-store',
      });
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise((ok, no) => {
    server.on('error', no);
    server.listen(port, '127.0.0.1', () =>
      ok({
        base: `http://127.0.0.1:${server.address().port}`,
        stop: () => {
          server.closeAllConnections();
          server.close();
        },
      }),
    );
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await serve(+process.argv[2] || 8080);
  console.log(`Lineal is running at ${s.base}`);
}
