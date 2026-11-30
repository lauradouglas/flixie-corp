// Local preview of this project's exact static routes; Azure staging remains the authority.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function createPreviewServer() {
  const root = resolve('dist');
  const config = JSON.parse(await readFile(resolve(root, 'staticwebapp.config.json'), 'utf8'));
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', ...config.mimeTypes };
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      if (config.trailingSlash === 'never' && pathname.length > 1 && pathname.endsWith('/')) {
        response.writeHead(301, { Location: url.pathname.replace(/\/+$/, '') + url.search });
        return response.end();
      }
      const route = config.routes.find(rule => rule.route === pathname || (rule.route.endsWith('/*') && pathname.startsWith(rule.route.slice(0, -1))));
      if (route?.redirect) {
        response.writeHead(route.statusCode || 301, { Location: route.redirect + (url.search ? (route.redirect.includes('?') ? '&' + url.search.slice(1) : url.search) : '') });
        return response.end();
      }
      if (route?.statusCode === 404) {
        response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', ...config.globalHeaders, ...route.headers });
        const body = await readFile(resolve(root, '.' + config.responseOverrides['404'].rewrite));
        return response.end(request.method === 'HEAD' ? undefined : body);
      }
      const resource = route?.rewrite || (pathname === '/' ? '/index.html' : pathname);
      let file = resolve(root, '.' + resource);
      if (!file.startsWith(root + sep)) throw new Error('Invalid path');
      if (!route?.rewrite && (await stat(file)).isDirectory()) file = resolve(file, 'index.html');
      if (!route && config.trailingSlash === 'never' && pathname.endsWith('/index.html')) {
        await stat(file);
        response.writeHead(301, { Location: pathname.slice(0, -'/index.html'.length) + url.search });
        return response.end();
      }
      const body = await readFile(file);
      response.writeHead(route?.statusCode || 200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', ...config.globalHeaders, ...route?.headers });
      response.end(request.method === 'HEAD' ? undefined : body);
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' });
      response.end(request.method === 'HEAD' ? undefined : await readFile(resolve(root, '404.html')));
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 4173);
  const server = await createPreviewServer();
  server.listen(port, '127.0.0.1', () => console.log(`Static site preview: http://127.0.0.1:${port}`));
}
