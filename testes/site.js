// Serve o conteúdo de dist em http://localhost:4173 com os mesmos cabeçalhos e rotas do vercel.json.
// Assim os roteiros de navegador também provam que a proteção do site não atrapalha o app.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { gzipSync } = require('zlib');

const pasta = path.join(__dirname, '..', 'dist');
const { rewrites, headers } = require('../vercel.json');
const tipos = { '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.css': 'text/css', '.html': 'text/html', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
// A única diferença: aqui o Supabase é o desta máquina.
const local = (v) => v.replaceAll('https://rjjhhhrelghnootepovx.supabase.co', 'http://127.0.0.1:54321').replaceAll('wss://rjjhhhrelghnootepovx.supabase.co', 'ws://127.0.0.1:54321');
const regras = headers.map((h) => ({ quando: new RegExp(`^${h.source}$`), lista: h.headers }));
const volta = new RegExp(`^${rewrites[0].source}$`);
const prontos = new Map();

http
  .createServer((req, res) => {
    const url = decodeURI(req.url.split('?')[0]);
    let arquivo = path.join(pasta, url === '/' ? 'index.html' : url);
    const existe = arquivo.startsWith(pasta) && fs.existsSync(arquivo) && !fs.statSync(arquivo).isDirectory();
    if (!existe && !volta.test(url)) return res.writeHead(404).end();
    if (!existe) arquivo = path.join(pasta, rewrites[0].destination);
    for (const r of regras) if (r.quando.test(url)) r.lista.forEach((h) => res.setHeader(h.key, local(h.value)));
    res.setHeader('content-type', tipos[path.extname(arquivo)] ?? 'application/octet-stream');
    res.setHeader('content-encoding', 'gzip');
    const versao = `${arquivo}:${fs.statSync(arquivo).mtimeMs}`;
    if (!prontos.has(versao)) prontos.set(versao, gzipSync(fs.readFileSync(arquivo)));
    res.end(prontos.get(versao));
  })
  .listen(4173, () => console.log('http://localhost:4173'));
