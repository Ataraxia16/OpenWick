// Settings → Network: reading proxy addresses, which requests go through which proxy, and real
// requests through small HTTP and SOCKS5 proxies running on this computer (no internet needed).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';

process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ow-proxy-'));
for (const k of ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy', 'NO_PROXY', 'no_proxy', 'OW_PROXY', 'OW_PROXY_SYSTEM']) delete process.env[k];
const px = await import('../lib/proxy.js');

// ---------- addresses and rules ----------

test('proxy addresses are read as HTTP, HTTPS or SOCKS5 with a port', () => {
  assert.deepEqual(px.parseProxy('10.0.0.5:3128'), { protocol: 'http', host: '10.0.0.5', port: 3128, auth: null });
  assert.deepEqual(px.parseProxy(' http://proxy.corp:8080 '), { protocol: 'http', host: 'proxy.corp', port: 8080, auth: null });
  assert.deepEqual(px.parseProxy('socks5://127.0.0.1:1080'), { protocol: 'socks5', host: '127.0.0.1', port: 1080, auth: null });
  assert.equal(px.parseProxy('socks5h://gate:9050').protocol, 'socks5');
  assert.equal(px.parseProxy('https://secure.proxy:443').protocol, 'https');
  assert.equal(px.parseProxy('socks5://[::1]:1080').host, '::1');
  for (const bad of ['', 'proxy.corp', 'proxy.corp:0', 'proxy.corp:70000', 'ftp://x:21', 'socks4://x:1080', 'http://x:80/path', 'user:pw@x:80', 'not a proxy'])
    assert.equal(px.parseProxy(bad), null, bad);
  // The environment may carry a user name and password; typed-in addresses may not.
  assert.deepEqual(px.parseProxy('http://me:p%40ss@x:3128', { allowAuth: true }).auth, { user: 'me', pass: 'p@ss' });
  assert.equal(px.showProxy(px.parseProxy('http://me:secret@x:3128', { allowAuth: true })), 'http://x:3128');
});

test('loopback is never proxied, and NO_PROXY and system answers are understood', () => {
  for (const h of ['localhost', '127.0.0.1', '127.8.9.1', '::1', '[::1]', 'app.localhost']) assert.ok(px.isLocal(h), h);
  for (const h of ['example.com', '10.0.0.1', '128.0.0.1']) assert.ok(!px.isLocal(h), h);
  assert.ok(px.noProxyMatches('.corp.example, intranet', 'a.corp.example', 443));
  assert.ok(px.noProxyMatches('corp.example', 'corp.example', 443));
  assert.ok(px.noProxyMatches('corp.example', 'deep.a.corp.example', 443));
  assert.ok(px.noProxyMatches('api.x.com:443', 'api.x.com', 443));
  assert.ok(!px.noProxyMatches('api.x.com:443', 'api.x.com', 80));
  assert.ok(!px.noProxyMatches('corp.example', 'notcorp.example', 443));
  assert.ok(px.noProxyMatches('*', 'anything', 80));
  assert.deepEqual(px.parsePac('PROXY gate:8080; DIRECT'), { protocol: 'http', host: 'gate', port: 8080, auth: null });
  assert.equal(px.parsePac('SOCKS5 s:1080').protocol, 'socks5');
  assert.equal(px.parsePac('QUIC q:443; HTTPS h:443').protocol, 'https');
  assert.equal(px.parsePac('DIRECT'), null);
  assert.equal(px.parsePac(''), null);
});

test('a setting is checked before it is used', () => {
  assert.deepEqual(px.validate({}), { mode: 'system', manual: '' });
  assert.deepEqual(px.validate({ mode: 'manual', manual: ' socks5://h:1 ' }), { mode: 'manual', manual: 'socks5://h:1' });
  assert.throws(() => px.validate({ mode: 'manual', manual: 'h' }), /host:port/);
  assert.throws(() => px.validate({ mode: 'sometimes' }), /mode/);
});

test('each mode picks the right route, and the environment keeps working', async () => {
  const yahoo = 'https://query1.finance.yahoo.com/v8/finance/chart/X';
  try {
    px.applySetting({ mode: 'off' });
    process.env.HTTPS_PROXY = 'http://envproxy:3128';
    assert.equal(await px.proxyFor(yahoo), null, 'off ignores the environment');

    px.applySetting({ mode: 'manual', manual: 'socks5://10.1.1.1:1080' });
    assert.equal(px.showProxy(await px.proxyFor(yahoo)), 'socks5://10.1.1.1:1080');
    assert.equal(await px.proxyFor('http://127.0.0.1:3777/api/health'), null, 'the app itself stays direct');

    px.applySetting({ mode: 'system' });
    assert.equal(px.showProxy(await px.proxyFor(yahoo)), 'http://envproxy:3128', 'HTTPS_PROXY');
    process.env.NO_PROXY = '.yahoo.com';
    assert.equal(await px.proxyFor(yahoo), null, 'NO_PROXY');
    delete process.env.NO_PROXY;
    delete process.env.HTTPS_PROXY;
    process.env.HTTP_PROXY = 'http://plain:80';
    assert.equal(px.showProxy(await px.proxyFor('http://feeds.example/rss')), 'http://plain:80');
    delete process.env.HTTP_PROXY;
    assert.equal(await px.proxyFor(yahoo), null, 'nothing set: direct');

    // The desktop app answers for the computer's settings (looked up once per site for a minute).
    let asked = 0;
    px.setSystemResolver(async () => (asked++, 'PROXY corp-gw:8080; DIRECT'));
    assert.equal(px.showProxy(await px.proxyFor(yahoo)), 'http://corp-gw:8080');
    await px.proxyFor(yahoo);
    assert.equal(asked, 1);
    // A test of another setting doesn't change what everything else uses.
    const tried = await px.withSetting({ mode: 'off' }, () => px.proxyFor(yahoo));
    assert.equal(tried, null);
    assert.equal(px.showProxy(await px.proxyFor(yahoo)), 'http://corp-gw:8080');
    assert.equal(await px.describe(), 'http://corp-gw:8080');
    assert.deepEqual(px.chromiumRules(), { mode: 'system' });
  } finally {
    px.setSystemResolver(null);
    px.applySetting({ mode: 'system' });
    for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY']) delete process.env[k];
  }
});

test('Electron gets the same choice, with the app itself left direct', () => {
  assert.deepEqual(px.chromiumRules({ mode: 'off', manual: '' }), { mode: 'direct' });
  const m = px.chromiumRules({ mode: 'manual', manual: 'socks5://10.0.0.2:1080' });
  assert.equal(m.mode, 'fixed_servers');
  assert.equal(m.proxyRules, 'socks5://10.0.0.2:1080');
  assert.match(m.proxyBypassRules, /<local>/);
  assert.match(m.proxyBypassRules, /127\.0\.0\.1/);
});

test('a saved setting is kept, applied at once and passed on to child processes', () => {
  const seen = [];
  const off = px.onChange((s) => seen.push(s.mode));
  px.applySetting({ mode: 'manual', manual: '10.9.9.9:3128' }, { save: true });
  off();
  assert.deepEqual(seen, ['manual']);
  assert.equal(px.readSetting().manual, '10.9.9.9:3128');
  assert.deepEqual(JSON.parse(process.env.OW_PROXY), { mode: 'manual', manual: '10.9.9.9:3128' });
  assert.match(px.proxyNote(), /10\.9\.9\.9:3128/);
  px.applySetting({ mode: 'system' }, { save: true });
  assert.equal(px.readSetting().mode, 'system');
});

// ---------- real requests through proxies on this computer ----------

// The "internet": one server on loopback. The proxies send every host name to it, so a request for
// http://data.example.test/ only works if it really went through a proxy.
let target, httpProxy, socksProxy, log;
const TARGET_HOST = 'data.example.test';
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
let targetPort;
before(async () => {
  log = [];
  target = http.createServer((req, res) => {
    if (req.url === '/hello') return res.end(`hello ${req.headers.host}`);
    if (req.url === '/gz') {
      res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' });
      return res.end(zlib.gzipSync(JSON.stringify({ ok: true, n: 42 })));
    }
    if (req.url === '/br') {
      res.writeHead(200, { 'content-encoding': 'br' });
      return res.end(zlib.brotliCompressSync('brotli body'));
    }
    if (req.url === '/move') return res.writeHead(302, { location: '/hello' }).end();
    if (req.url === '/none') return res.writeHead(204).end();
    if (req.url === '/echo') {
      let b = '';
      req.on('data', (d) => (b += d)).on('end', () => res.end(`${req.method} ${req.headers['content-type']} ${b}`));
      return;
    }
    if (req.url === '/hang') return res.writeHead(200).write('partial');
    res.writeHead(404).end('no');
  });
  targetPort = await listen(target);
  const toTarget = (host) => (host === TARGET_HOST ? ['127.0.0.1', targetPort] : ['127.0.0.1', 1]);

  httpProxy = http.createServer((req, res) => {
    log.push(`http ${req.url}`);
    const u = new URL(req.url);
    const [h, p] = toTarget(u.hostname);
    const up = http.request({ host: h, port: p, path: u.pathname + u.search, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on('error', () => res.writeHead(502).end());
    req.pipe(up);
  });
  httpProxy.on('connect', (req, sock, head) => {
    log.push(`connect ${req.url}`);
    if (req.url.startsWith('secret.')) return sock.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
    const [h, p] = toTarget(req.url.split(':')[0]);
    const up = net.connect(p, h, () => {
      sock.write('HTTP/1.1 200 Connection established\r\n\r\n');
      up.write(head);
      up.pipe(sock).on('error', () => {});
      sock.pipe(up).on('error', () => {});
    });
    up.on('error', () => sock.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
  });
  await listen(httpProxy);

  socksProxy = net.createServer((sock) => {
    sock.on('error', () => {});
    let buf = Buffer.alloc(0), stage = 0;
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      if (stage === 0 && buf.length >= 2 + buf[1]) {
        buf = buf.subarray(2 + buf[1]);
        sock.write(Buffer.from([5, 0]));
        stage = 1;
      }
      if (stage !== 1 || buf.length < 5 || buf[3] !== 3 || buf.length < 7 + buf[4]) return;
      const host = buf.subarray(5, 5 + buf[4]).toString();
      const port = buf.readUInt16BE(5 + buf[4]);
      stage = 2;
      sock.off('data', onData);
      log.push(`socks ${host}:${port}`);
      if (host !== TARGET_HOST) return sock.end(Buffer.from([5, 4, 0, 1, 0, 0, 0, 0, 0, 0]));
      const up = net.connect(targetPort, '127.0.0.1', () => {
        sock.write(Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0]));
        up.pipe(sock).on('error', () => {});
        sock.pipe(up).on('error', () => {});
      });
    };
    sock.on('data', onData);
  });
  await listen(socksProxy);
  px.installProxy();
});
after(() => {
  px.applySetting({ mode: 'system' });
  for (const s of [target, httpProxy, socksProxy]) s.closeAllConnections?.(), s.close();
});
const manual = (srv, scheme = '') => px.applySetting({ mode: 'manual', manual: `${scheme}127.0.0.1:${srv.address().port}` });

test('fetch goes through an HTTP proxy', async () => {
  manual(httpProxy);
  log.length = 0;
  const r = await fetch(`http://${TARGET_HOST}/hello`);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), `hello ${TARGET_HOST}`);
  assert.deepEqual(log, [`http http://${TARGET_HOST}/hello`]);
});

test('fetch goes through a SOCKS5 proxy, with host names left to the proxy', async () => {
  manual(socksProxy, 'socks5://');
  log.length = 0;
  const j = await (await fetch(`http://${TARGET_HOST}/gz`)).json();
  assert.deepEqual(j, { ok: true, n: 42 });
  assert.equal(await (await fetch(`http://${TARGET_HOST}/br`)).text(), 'brotli body');
  assert.ok(log.every((l) => l === `socks ${TARGET_HOST}:80`) && log.length >= 1);
});

test('redirects, request bodies, empty answers and timeouts behave like fetch', async () => {
  manual(socksProxy, 'socks5://');
  const moved = await fetch(`http://${TARGET_HOST}/move`);
  assert.equal(await moved.text(), `hello ${TARGET_HOST}`);
  assert.equal(moved.redirected, true);
  assert.equal(moved.url, `http://${TARGET_HOST}/hello`);
  const manualRedirect = await fetch(`http://${TARGET_HOST}/move`, { redirect: 'manual' });
  assert.equal(manualRedirect.status, 302);
  const posted = await fetch(`http://${TARGET_HOST}/echo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' });
  assert.equal(await posted.text(), 'POST application/json {"a":1}');
  const none = await fetch(`http://${TARGET_HOST}/none`);
  assert.equal(none.status, 204);
  assert.equal(none.body, null);
  await assert.rejects(fetch(`http://${TARGET_HOST}/hang`, { signal: AbortSignal.timeout(300) }).then((r) => r.text()), (e) => e.name === 'TimeoutError');
});

test('a CONNECT tunnel carries a raw connection', async () => {
  const proxy = px.parseProxy(`127.0.0.1:${httpProxy.address().port}`);
  const sock = await px.openTunnel(proxy, TARGET_HOST, 80);
  sock.write(`GET /hello HTTP/1.1\r\nHost: ${TARGET_HOST}\r\nConnection: close\r\n\r\n`);
  sock.resume();
  let text = '';
  for await (const d of sock) text += d;
  assert.match(text, /^HTTP\/1\.1 200/);
  assert.match(text, new RegExp(`hello ${TARGET_HOST}`));
  await assert.rejects(px.openTunnel(proxy, 'secret.example.test', 443), /user name and password/);
});

test('the app itself is never sent through the proxy, and failures say why', async () => {
  manual(socksProxy, 'socks5://');
  log.length = 0;
  assert.equal(await (await fetch(`http://127.0.0.1:${targetPort}/hello`)).text(), `hello 127.0.0.1:${targetPort}`);
  assert.deepEqual(log, []);
  await assert.rejects(fetch('http://elsewhere.example.test/'), (e) => e instanceof TypeError && /couldn't reach elsewhere\.example\.test \(host unreachable\)/.test(e.cause?.message));
  px.applySetting({ mode: 'manual', manual: '127.0.0.1:1' });
  await assert.rejects(fetch(`http://${TARGET_HOST}/hello`), (e) => e instanceof TypeError && e.cause?.code === 'ECONNREFUSED');
});

test('a test of another setting runs beside the saved one', async () => {
  manual(httpProxy);
  log.length = 0;
  const viaSocks = await px.withSetting({ mode: 'manual', manual: `socks5://127.0.0.1:${socksProxy.address().port}` }, () => fetch(`http://${TARGET_HOST}/hello`).then((r) => r.text()));
  const viaHttp = await fetch(`http://${TARGET_HOST}/hello`).then((r) => r.text());
  assert.equal(viaSocks, viaHttp);
  assert.deepEqual(log, [`socks ${TARGET_HOST}:80`, `http http://${TARGET_HOST}/hello`]);
});
