// Serve the self-contained game to peers on one local IPv4 subnet.
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { BlockList } from 'node:net';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const address = process.argv[2];
const follow = process.argv[3] === '--follow';
const initial = networkInterfaces();
const device = Object.keys(initial).find((name) =>
  initial[name].some((entry) => !entry.internal && entry.family === 'IPv4' && entry.address === address),
);
const nic = initial[device]?.find((entry) => entry.address === address);
if (!nic?.cidr || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) {
  throw new Error('Supply a private IPv4 address assigned to this Mac.');
}
const peers = new BlockList();
const prefix = Number(nic.cidr.split('/')[1]);
peers.addSubnet(address, prefix);
const port = 8080;
const game = new URL('./release/Sakura-Showdown.html', import.meta.url);
const server = createServer(async (req, res) => {
  if (!peers.check(req.socket.remoteAddress, 'ipv4')) return res.writeHead(403).end();
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  }
  const path = req.url.split('?')[0];
  if (path === '/favicon.ico') return res.writeHead(204).end();
  if (path !== '/' && path !== '/Sakura-Showdown.html') return res.writeHead(404).end();
  try {
    const html = await readFile(game);
    const compress = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const body = compress ? gzipSync(html, { level: 1 }) : html;
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Accept-Encoding',
      ...(compress && { 'Content-Encoding': 'gzip' }),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(503).end();
  }
});
// A DHCP renewal can leave a macOS listener bound to a stale address.
// Follow only the original interface and subnet, and pause when away.
function listen(host) {
  server.listen(port, host);
}
server.on('listening', () => console.log(`Sakura Showdown is live at http://${server.address().address}:${port}/`));
let closing = false;
function refresh() {
  if (closing) return;
  const host = networkInterfaces()[device]?.find((entry) =>
    !entry.internal && entry.family === 'IPv4' && entry.cidr?.endsWith('/' + prefix) &&
    peers.check(entry.address, 'ipv4')
  )?.address;
  const current = server.address()?.address;
  if (current === host) return;
  if (current) {
    closing = true;
    server.close(() => {
      closing = false;
      if (timer) refresh();
    });
  } else if (host) {
    listen(host);
  }
}
let timer;
if (follow) {
  server.on('error', (error) => {
    if (!['EADDRNOTAVAIL', 'EADDRINUSE'].includes(error.code)) throw error;
    console.error('Waiting for the Wi-Fi address and port', error.code);
  });
  timer = setInterval(refresh, 5000);
}
listen(address);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(timer);
    timer = undefined;
    if (server.listening) server.close();
  });
}
