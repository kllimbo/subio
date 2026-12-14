const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '../../.test-dist');
const types = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  svg: 'image/svg+xml',
  png: 'image/png',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
};
function fixture(changeDirectory = true) {
  if (changeDirectory) process.chdir(root);
  const files = JSON.parse(fs.readFileSync(path.join(root, 'icons/manifest.json'), 'utf8')).files;
  assert.deepEqual(
    files.filter((f) => !fs.existsSync(path.join(root, 'icons', f))),
    [],
  );
  const server = http
    .createServer((request, response) => {
      const file =
        decodeURIComponent(new URL(request.url, 'http://localhost').pathname.slice(1)) || 'index.html';
      const full = path.resolve(root, file);
      if (!full.startsWith(root + path.sep) || !fs.statSync(full, { throwIfNoEntry: false })?.isFile())
        return response.writeHead(404).end();
      response.setHeader('Content-Type', types[file.split('.').pop()] || 'image/jpeg');
      const bytes = fs.readFileSync(full);
      response.end(server.transform?.(file, bytes) ?? bytes);
    })
    .listen(0, '127.0.0.1');
  return server;
}
module.exports = { fixture };
