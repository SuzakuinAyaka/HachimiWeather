import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

const port = Number(process.env.PORT ?? 43173);
const mimeTypes = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' };
const route = /^\/(?:index\.html|(?:src|assets)\/[a-z][a-z0-9-]*\.(?:css|js|svg)|src\/locales\/[a-z][a-z0-9-]*\.js)$/i;

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const path = pathname === '/' ? '/index.html' : pathname;
  if (!route.test(path)) {
    response.writeHead(404).end();
    return;
  }
  const file = new URL(`..${path}`, import.meta.url);
  try {
    const { size } = await stat(file);
    const extension = path.split('.').at(-1).toLowerCase();
    response.writeHead(200, { 'Content-Type': `${mimeTypes[extension]}; charset=utf-8`, 'Content-Length': size });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Hachimi Weather · http://127.0.0.1:${port}`));
