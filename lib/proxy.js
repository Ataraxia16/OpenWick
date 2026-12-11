// The network proxy for every request OpenWick makes to the internet: prices, news, calendars, logos,
// webhooks, and (in the desktop app, through Electron) the update check. Settings → Network picks:
//   system  the default. HTTPS_PROXY / HTTP_PROXY / ALL_PROXY (and NO_PROXY) when they're set;
//           otherwise, in the desktop app, the computer's own proxy settings, read through Electron.
//   manual  one proxy: "host:port" or "http://host:port" (HTTP), "https://host:port", or
//           "socks5://host:port" (host names are looked up by the proxy).
//   off     straight to the internet, whatever the environment says.
// The app's own server (127.0.0.1, localhost, ::1) is never proxied. A change applies to the next
// request; nothing needs a restart.
//
// installProxy() swaps the global fetch for one that sends a request through the proxy when there is
// one and calls Node's own fetch otherwise, so every module that calls fetch() is covered. The same
// fetch refuses hosts that aren't on the approved list in lib/hosts.js, on every redirect too. Tunnels
// (HTTP CONNECT, SOCKS5) are built here on node:net and node:tls, so there's no dependency.
// Child processes (logo and list downloads) get the setting through OW_PROXY.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import zlib from "node:zlib";
import { Readable } from "node:stream";
import { AsyncLocalStorage } from "node:async_hooks";
import * as store from "./store.js";
import { allowedUrl, HostNotAllowed } from "./hosts.js";

export const MODES = ["system", "manual", "off"];
const env = process.env;
const CONNECT_TIMEOUT = 30000;
const originalFetch = globalThis.__owOriginalFetch || globalThis.fetch;

// ---------- reading a proxy address ----------

// "host:port", "http://host:port", "https://host:port", "socks5://host:port" (also socks5h://).
// Environment variables may also carry user:password@, which is passed on to the proxy.
// Returns { protocol: "http" | "https" | "socks5", host, port, auth } or null.
export function parseProxy(text, { allowAuth = false } = {}) {
  let s = String(text ?? "").trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `http://${s}`;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const scheme = u.protocol.slice(0, -1).toLowerCase();
  const protocol = scheme === "socks5h" ? "socks5" : scheme;
  if (!["http", "https", "socks5"].includes(protocol)) return null;
  if ((u.username || u.password) && !allowAuth) return null;
  if ((u.pathname && u.pathname !== "/") || u.search || u.hash) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host) return null;
  const port = Number(u.port || { http: 80, https: 443, socks5: 1080 }[protocol]);
  if (!(port >= 1 && port <= 65535)) return null;
  // A port is required when the address is typed in ("proxy.example.com" alone is a mistake).
  // (URL drops a scheme's default port, so look at what was written.)
  const written = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split("/")[0];
  if (!/:\d+$/.test(written) && !allowAuth) return null;
  const auth = u.username ? { user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) } : null;
  return { protocol, host, port, auth };
}

// How a proxy is shown: never with its password.
export const showProxy = (p) => (p ? `${p.protocol}://${p.host.includes(":") ? `[${p.host}]` : p.host}:${p.port}` : "");

// Loopback is never proxied: that's the app talking to itself.
export function isLocal(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h.endsWith(".localhost") || h === "::1" || /^127\.\d+\.\d+\.\d+$/.test(h) || h === "0.0.0.0";
}

// NO_PROXY: "*", or a comma list of hosts, ".domains", "domain" (covers its subdomains), host:port.
export function noProxyMatches(list, hostname, port) {
  const h = String(hostname).toLowerCase().replace(/^\[|\]$/g, "");
  for (let rule of String(list || "").split(/[\s,]+/)) {
    rule = rule.trim().toLowerCase();
    if (!rule) continue;
    if (rule === "*") return true;
    let rulePort = "";
    const hp = rule.match(/^([^:\]]+):(\d+)$/) || rule.match(/^\[(.+)\]:(\d+)$/);
    if (hp) [, rule, rulePort] = hp;
    if (rulePort && String(port) !== rulePort) continue;
    rule = rule.replace(/^\*?\./, ".").replace(/^\[|\]$/g, "");
    if (rule.startsWith(".") ? h.endsWith(rule) || h === rule.slice(1) : h === rule || h.endsWith(`.${rule}`)) return true;
  }
  return false;
}

// The answer of a system or PAC lookup ("PROXY a:8080; SOCKS5 b:1080; DIRECT"): the first entry
// OpenWick can use. null means go direct.
export function parsePac(answer) {
  for (const part of String(answer || "").split(";")) {
    const [kind, addr] = part.trim().split(/\s+/);
    const k = (kind || "").toUpperCase();
    if (k === "DIRECT") return null;
    const protocol = { PROXY: "http", HTTP: "http", HTTPS: "https", SOCKS5: "socks5" }[k];
    if (protocol && addr) {
      const p = parseProxy(`${protocol}://${addr}`);
      if (p) return p;
    }
  }
  return null;
}

// ---------- the setting ----------

// { mode, manual } as saved in data/proxy.json. A bad saved address falls back to the system proxy.
export function readSetting() {
  const s = store.read("proxy", null) || {};
  return normalise(s);
}
function normalise(s) {
  const mode = MODES.includes(s?.mode) ? s.mode : "system";
  const manual = String(s?.manual ?? "").trim().slice(0, 300);
  return { mode, manual };
}
// Throws a message for the person when the setting can't be used.
export function validate(s) {
  const n = normalise(s);
  if (s?.mode && !MODES.includes(s.mode)) throw Object.assign(new Error("Unknown proxy mode"), { status: 400 });
  if (n.mode === "manual" && !parseProxy(n.manual)) throw Object.assign(new Error("Enter the proxy as host:port, or socks5://host:port"), { status: 400, key: "bad-address" });
  return n;
}

let setting = { mode: "system", manual: "" };
let systemResolver = null; // desktop app: (url) => Promise<"PROXY h:p; DIRECT"> from Electron
let lastSystemAnswer = ""; // for child processes, which can't ask Electron themselves
const systemCache = new Map(); // origin -> { at, proxy }
const SYSTEM_TTL = 60e3;
const override = new AsyncLocalStorage();
const listeners = new Set();

export const currentSetting = () => ({ ...setting });
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Applies a setting at once: open tunnels are closed, so the next request uses the new route.
export function applySetting(s, { save = false } = {}) {
  setting = validate(s);
  if (save) store.write("proxy", { ...setting, updated: new Date().toISOString() });
  systemCache.clear();
  closeAgents();
  shareWithChildren();
  for (const fn of listeners) {
    try {
      fn(setting);
    } catch {
      /* a listener's problem isn't the setting's */
    }
  }
  return setting;
}

export function setSystemResolver(fn) {
  systemResolver = fn;
  systemCache.clear();
}

// The proxy settings from the environment (HTTPS_PROXY and friends).
export function envProxy(scheme = "https:") {
  const pick = (...names) => names.map((n) => env[n]).find((v) => v && v.trim());
  const raw = scheme === "http:" ? pick("HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy") : pick("HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy");
  return raw ? parseProxy(raw, { allowAuth: true }) : null;
}
const envNoProxy = () => env.NO_PROXY || env.no_proxy || "";

// Runs fn with a different setting for the requests it makes (Settings → Network → Test connection
// tries what's typed in before it's saved). Other requests keep the saved setting.
export function withSetting(s, fn) {
  return override.run(validate(s), fn);
}

// The proxy for one URL under the setting in force, or null for a direct connection.
export async function proxyFor(target) {
  const u = target instanceof URL ? target : new URL(target);
  if (isLocal(u.hostname) || !/^https?:$/.test(u.protocol)) return null;
  const s = override.getStore() || setting;
  if (s.mode === "off") return null;
  if (s.mode === "manual") return parseProxy(s.manual);
  // system: the environment first, then the computer's settings (desktop app), else direct.
  const port = u.port || (u.protocol === "https:" ? 443 : 80);
  const fromEnv = envProxy(u.protocol);
  if (fromEnv) return noProxyMatches(envNoProxy(), u.hostname, port) ? null : fromEnv;
  if (systemResolver) {
    const hit = systemCache.get(u.origin);
    if (hit && Date.now() - hit.at < SYSTEM_TTL) return hit.proxy;
    let answer = "";
    try {
      answer = await Promise.race([systemResolver(u.href), new Promise((r) => setTimeout(() => r(""), 3000))]);
    } catch {
      answer = "";
    }
    lastSystemAnswer = answer || lastSystemAnswer;
    const proxy = parsePac(answer);
    systemCache.set(u.origin, { at: Date.now(), proxy });
    return proxy;
  }
  if (env.OW_PROXY_SYSTEM) return parsePac(env.OW_PROXY_SYSTEM);
  return null;
}

// What the Network page shows as "in use now", for a typical data source.
export async function describe(s = setting) {
  const run = () => proxyFor("https://query1.finance.yahoo.com/");
  const p = s === setting ? await run() : await withSetting(s, run);
  return p ? showProxy(p) : "";
}

// The same choice for Electron's own network (the update check, and anything the windows load),
// as session.setProxy() takes it. The app's own server stays direct.
export function chromiumRules(s = setting) {
  const bypass = ["<local>", "127.0.0.1", "localhost", "[::1]"];
  if (s.mode === "off") return { mode: "direct" };
  const fixed = (p, extra = []) => ({ mode: "fixed_servers", proxyRules: showProxy(p), proxyBypassRules: [...bypass, ...extra].join(";") });
  if (s.mode === "manual") {
    const p = parseProxy(s.manual);
    return p ? fixed(p) : { mode: "system" };
  }
  const e = envProxy();
  if (e) return fixed(e, envNoProxy().split(/[\s,]+/).filter((r) => r && r !== "*"));
  return { mode: "system" };
}

// Child processes (logo and list downloads) inherit the setting through the environment.
function shareWithChildren() {
  env.OW_PROXY = JSON.stringify(setting);
  if (lastSystemAnswer) env.OW_PROXY_SYSTEM = lastSystemAnswer;
}
// Desktop app, system mode: look the proxy up once now, so child processes get it too.
export async function primeSystem() {
  if (setting.mode !== "system" || !systemResolver || envProxy()) return;
  await proxyFor("https://query1.finance.yahoo.com/");
  shareWithChildren();
}

// ---------- tunnels ----------

const once = (emitter, ok, bad) =>
  new Promise((resolve, reject) => {
    const onOk = (...a) => (cleanup(), resolve(a));
    const onBad = (e) => (cleanup(), reject(e));
    const cleanup = () => (emitter.off(ok, onOk), emitter.off(bad, onBad));
    emitter.on(ok, onOk);
    emitter.on(bad, onBad);
  });

function connectToProxy(proxy) {
  const opts = { host: proxy.host, port: proxy.port };
  const socket = proxy.protocol === "https" ? tls.connect({ ...opts, servername: net.isIP(proxy.host) ? undefined : proxy.host, ALPNProtocols: ["http/1.1"] }) : net.connect(opts);
  socket.setTimeout(CONNECT_TIMEOUT, () => socket.destroy(Object.assign(new Error(`The proxy ${showProxy(proxy)} didn't answer`), { code: "ETIMEDOUT" })));
  return socket;
}
const basic = (auth) => `Basic ${Buffer.from(`${auth.user}:${auth.pass}`).toString("base64")}`;

// Reads from a socket until `enough(buffer)` says how many bytes the answer took (or -1 for more).
function readUntil(socket, enough) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      let n;
      try {
        n = enough(buf);
      } catch (e) {
        return done(e);
      }
      if (n >= 0) {
        done(null, buf.subarray(0, n));
        if (buf.length > n) socket.unshift(buf.subarray(n));
      }
    };
    const onEnd = () => done(Object.assign(new Error("The proxy closed the connection"), { code: "ECONNRESET" }));
    const done = (e, v) => {
      socket.off("data", onData).off("error", done).off("end", onEnd).off("close", onEnd);
      socket.pause();
      e ? reject(e) : resolve(v);
    };
    socket.on("data", onData).on("error", done).on("end", onEnd).on("close", onEnd);
    socket.resume();
  });
}

const proxyError = (msg, code = "EPROXY") => Object.assign(new Error(msg), { code });

// HTTP CONNECT: ask the proxy for a raw tunnel to host:port.
async function connectTunnel(proxy, host, port) {
  const socket = connectToProxy(proxy);
  try {
    await once(socket, proxy.protocol === "https" ? "secureConnect" : "connect", "error");
    const target = `${host.includes(":") ? `[${host}]` : host}:${port}`;
    socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n${proxy.auth ? `Proxy-Authorization: ${basic(proxy.auth)}\r\n` : ""}\r\n`);
    const head = (await readUntil(socket, (b) => {
      const i = b.indexOf("\r\n\r\n");
      if (i < 0 && b.length > 16384) throw proxyError(`The proxy ${showProxy(proxy)} gave an answer OpenWick couldn't read`);
      return i < 0 ? -1 : i + 4;
    })).toString("latin1");
    const status = Number(head.match(/^HTTP\/1\.[01] (\d{3})/)?.[1]);
    if (status !== 200) throw proxyError(status === 407 ? `The proxy ${showProxy(proxy)} asks for a user name and password` : `The proxy ${showProxy(proxy)} refused the connection to ${host} (${status || "no answer"})`);
    return socket;
  } catch (e) {
    socket.destroy();
    throw e;
  }
}

// SOCKS5 (RFC 1928, with RFC 1929 user/password): the host name goes to the proxy unresolved.
const SOCKS_REPLY = ["", "general failure", "not allowed by the proxy's rules", "network unreachable", "host unreachable", "connection refused", "TTL expired", "command not supported", "address type not supported"];
async function socksTunnel(proxy, host, port) {
  const socket = connectToProxy(proxy);
  try {
    await once(socket, proxy.protocol === "https" ? "secureConnect" : "connect", "error");
    socket.write(Buffer.from(proxy.auth ? [5, 2, 0, 2] : [5, 1, 0]));
    const [ver, method] = await readUntil(socket, (b) => (b.length >= 2 ? 2 : -1));
    if (ver !== 5) throw proxyError(`${showProxy(proxy)} isn't a SOCKS5 proxy`);
    if (method === 2 && proxy.auth) {
      const u = Buffer.from(proxy.auth.user), p = Buffer.from(proxy.auth.pass);
      socket.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
      const [, st] = await readUntil(socket, (b) => (b.length >= 2 ? 2 : -1));
      if (st !== 0) throw proxyError(`The SOCKS5 proxy ${showProxy(proxy)} didn't accept the user name and password`);
    } else if (method !== 0) {
      throw proxyError(method === 2 ? `The SOCKS5 proxy ${showProxy(proxy)} asks for a user name and password` : `The SOCKS5 proxy ${showProxy(proxy)} offered no way in that OpenWick supports`);
    }
    let addr;
    if (net.isIPv4(host)) addr = Buffer.from([1, ...host.split(".").map(Number)]);
    else if (net.isIPv6(host)) {
      const full = new URL(`http://[${host}]/`).hostname.slice(1, -1);
      const groups = full.includes("::") ? (() => { const [a, b] = full.split("::"); const l = a ? a.split(":") : [], r = b ? b.split(":") : []; return [...l, ...Array(8 - l.length - r.length).fill("0"), ...r]; })() : full.split(":");
      addr = Buffer.from([4, ...groups.flatMap((g) => { const v = parseInt(g || "0", 16); return [v >> 8, v & 255]; })]);
    } else {
      const name = Buffer.from(host);
      if (name.length > 255) throw proxyError("Host name too long for SOCKS5");
      addr = Buffer.concat([Buffer.from([3, name.length]), name]);
    }
    socket.write(Buffer.concat([Buffer.from([5, 1, 0]), addr, Buffer.from([port >> 8, port & 255])]));
    const reply = await readUntil(socket, (b) => {
      if (b.length < 5) return -1;
      const len = b[3] === 1 ? 4 : b[3] === 4 ? 16 : b[3] === 3 ? 1 + b[4] : -9;
      if (len < 0) throw proxyError("The SOCKS5 proxy gave an answer OpenWick couldn't read");
      return b.length >= 4 + len + 2 ? 4 + len + 2 : -1;
    });
    if (reply[1] !== 0) throw proxyError(`The SOCKS5 proxy couldn't reach ${host} (${SOCKS_REPLY[reply[1]] || `code ${reply[1]}`})`);
    return socket;
  } catch (e) {
    socket.destroy();
    throw e;
  }
}

// A raw connection to host:port through the proxy (exported for the tests).
export function openTunnel(proxy, host, port) {
  return proxy.protocol === "socks5" ? socksTunnel(proxy, host, port) : connectTunnel(proxy, host, port);
}

// One keep-alive agent per proxy and target scheme. Its sockets are tunnels (TLS on top for https).
const agents = new Map();
function agentFor(proxy, secure) {
  const key = `${secure ? "s" : "p"}|${showProxy(proxy)}|${proxy.auth ? `${proxy.auth.user}:${proxy.auth.pass}` : ""}`;
  let a = agents.get(key);
  if (a) return a;
  const Base = secure ? https.Agent : http.Agent;
  a = new Base({ keepAlive: true, maxSockets: 16, timeout: 60000 });
  a.createConnection = (opts, cb) => {
    openTunnel(proxy, opts.host, Number(opts.port)).then(
      (raw) => {
        raw.setTimeout(0);
        // The handshake left the socket paused; plain http reads it directly, so let it flow again.
        if (!secure) return cb(null, raw.resume());
        const sock = tls.connect({ socket: raw, servername: opts.servername || (net.isIP(opts.host) ? undefined : opts.host), ALPNProtocols: ["http/1.1"], rejectUnauthorized: opts.rejectUnauthorized !== false });
        cb(null, sock);
      },
      (e) => cb(e),
    );
  };
  agents.set(key, a);
  return a;
}
function closeAgents() {
  for (const a of agents.values()) a.destroy();
  agents.clear();
}

// ---------- fetch through a proxy ----------

const NULL_BODY = new Set([101, 103, 204, 205, 304]);
const fetchFailed = (cause) => Object.assign(new TypeError("fetch failed"), { cause });

function decode(res) {
  const enc = String(res.headers["content-encoding"] || "").toLowerCase().trim();
  if (enc === "gzip" || enc === "x-gzip") return res.pipe(zlib.createGunzip({ finishFlush: zlib.constants.Z_SYNC_FLUSH }));
  if (enc === "deflate") return res.pipe(zlib.createInflate({ finishFlush: zlib.constants.Z_SYNC_FLUSH }));
  if (enc === "br") return res.pipe(zlib.createBrotliDecompress());
  return res;
}

// One request/response over the proxy. Resolves with { res, body } (body already decoded).
function requestVia(proxy, url, { method, headers, body, signal }) {
  return new Promise((resolve, reject) => {
    const secure = url.protocol === "https:";
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const port = Number(url.port || (secure ? 443 : 80));
    let opts, lib;
    if (!secure && proxy.protocol !== "socks5") {
      // Plain http through an HTTP proxy: the whole URL goes to the proxy.
      const viaTls = proxy.protocol === "https";
      lib = viaTls ? https : http;
      opts = { host: proxy.host, port: proxy.port, method, path: url.href, agent: false, headers: { ...headers, ...(proxy.auth ? { "Proxy-Authorization": basic(proxy.auth) } : {}) } };
      if (viaTls && !net.isIP(proxy.host)) opts.servername = proxy.host;
    } else {
      lib = secure ? https : http;
      opts = { host, port, method, path: url.pathname + url.search, headers, agent: agentFor(proxy, secure) };
      if (secure && !net.isIP(host)) opts.servername = host;
    }
    const req = lib.request(opts);
    const onAbort = () => {
      const why = signal.reason ?? new DOMException("This operation was aborted", "AbortError");
      req.destroy(why);
      reject(why);
    };
    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
    }
    req.on("error", (e) => {
      signal?.removeEventListener("abort", onAbort);
      reject(signal?.aborted ? signal.reason : fetchFailed(e));
    });
    req.on("response", (res) => {
      const stream = decode(res);
      if (signal) {
        const stop = () => stream.destroy(signal.reason);
        signal.addEventListener("abort", stop, { once: true });
        stream.once("close", () => signal.removeEventListener("abort", stop));
      }
      signal?.removeEventListener("abort", onAbort);
      resolve({ res, stream });
    });
    if (body?.length) req.end(body);
    else req.end();
  });
}

async function fetchVia(proxy, input, init = {}) {
  const request = new Request(input, init);
  const signal = init.signal ?? (input instanceof Request ? input.signal : undefined);
  const redirect = init.redirect ?? (input instanceof Request ? input.redirect : "follow");
  let method = request.method;
  let body = method === "GET" || method === "HEAD" ? null : Buffer.from(await request.arrayBuffer());
  const headers = {};
  request.headers.forEach((v, k) => (headers[k] = v));
  headers["accept-encoding"] ??= "gzip, deflate, br";
  headers["user-agent"] ??= "node";
  headers.accept ??= "*/*";
  if (body && headers["content-length"] == null) headers["content-length"] = String(body.length);
  let url = new URL(request.url);
  for (let hops = 0; ; hops++) {
    const { res, stream } = await requestVia(proxy, url, { method, headers: { ...headers, host: url.host }, body, signal });
    const status = res.statusCode;
    if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && redirect !== "manual") {
      res.resume();
      if (redirect === "error") throw fetchFailed(new Error(`Redirected to ${res.headers.location}`));
      if (hops >= 20) throw fetchFailed(new Error("Too many redirects"));
      const next = new URL(res.headers.location, url);
      if (status === 303 || ((status === 301 || status === 302) && method === "POST")) {
        method = "GET";
        body = null;
        delete headers["content-length"];
        delete headers["content-type"];
      }
      if (next.origin !== url.origin) delete headers.authorization;
      url = next;
      // A redirect can lead to a host the proxy rules treat differently (or to this computer).
      const p = await proxyFor(url);
      if (!p) return originalFetch(url, { method, headers: Object.fromEntries(Object.entries(headers).filter(([k]) => k !== "host")), body, signal, redirect });
      proxy = p;
      continue;
    }
    // The body is handed over decoded, so its encoding and length headers no longer apply.
    const decoded = stream !== res;
    const outHeaders = new Headers();
    for (let i = 0; i < res.rawHeaders.length; i += 2) {
      const k = res.rawHeaders[i];
      if (decoded && /^content-(encoding|length)$/i.test(k)) continue;
      try {
        outHeaders.append(k, res.rawHeaders[i + 1]);
      } catch {
        /* a header the web API won't hold */
      }
    }
    const nullBody = NULL_BODY.has(status) || method === "HEAD";
    if (nullBody) stream.resume();
    const response = new Response(nullBody ? null : Readable.toWeb(stream), { status, statusText: res.statusMessage || "", headers: outHeaders });
    Object.defineProperty(response, "url", { value: url.href, configurable: true });
    Object.defineProperty(response, "redirected", { value: hops > 0, configurable: true });
    return response;
  }
}

const refused = new Set();
function refuse(href) {
  let host = href;
  try {
    host = new URL(href).hostname;
  } catch {
    /* not a URL: fetch would refuse it anyway */
  }
  if (!refused.has(host)) {
    refused.add(host);
    console.warn(`Refused a request to ${host}: it isn't on the list of approved services in lib/hosts.js.`);
  }
  throw new TypeError("fetch failed", { cause: new HostNotAllowed(host) });
}

async function oneHop(input, init) {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
  let proxy = null;
  try {
    proxy = href ? await proxyFor(href) : null;
  } catch {
    proxy = null;
  }
  return proxy ? fetchVia(proxy, input, init) : originalFetch(input, init);
}

const REDIRECTS = [301, 302, 303, 307, 308];

// fetch(), with the proxy setting applied. Only the services in lib/hosts.js (and this computer):
// redirects are followed here, one hop at a time, so every address on the way is checked too (an
// approved site can't pass a request on to one that isn't). A refusal is logged once per host.
export async function proxiedFetch(input, init = {}) {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
  if (href && !allowedUrl(href)) refuse(href);
  const mode = init?.redirect ?? (input instanceof Request ? input.redirect : "follow");
  if (mode !== "follow" || !href) return oneHop(input, init);
  let res = await oneHop(input, { ...init, redirect: "manual" });
  let url = new URL(href);
  let method = String(init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  let next = { ...init, redirect: "manual" };
  let hops = 0;
  for (; REDIRECTS.includes(res.status) && res.headers.get("location"); hops++) {
    if (hops >= 20) throw new TypeError("fetch failed", { cause: new Error("Too many redirects") });
    const to = new URL(res.headers.get("location"), url);
    await res.body?.cancel().catch(() => {});
    if (!allowedUrl(to.href)) refuse(to.href);
    const headers = new Headers(next.headers || (input instanceof Request ? input.headers : undefined));
    if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) {
      method = "GET";
      next = { ...next, method: "GET", body: undefined };
      headers.delete("content-type");
      headers.delete("content-length");
    }
    if (to.origin !== url.origin) headers.delete("authorization");
    next = { ...next, headers };
    url = to;
    res = await oneHop(to.href, next);
  }
  if (hops) Object.defineProperty(res, "redirected", { value: true });
  return res;
}

// Puts proxiedFetch in place of the global fetch, with the setting from OW_PROXY (a parent process)
// or data/proxy.json. Safe to call more than once.
export function installProxy() {
  let s;
  try {
    s = env.OW_PROXY ? JSON.parse(env.OW_PROXY) : readSetting();
  } catch {
    s = readSetting();
  }
  try {
    applySetting(s);
  } catch {
    applySetting({ mode: "system" });
  }
  if (!globalThis.__owOriginalFetch) {
    globalThis.__owOriginalFetch = originalFetch;
    globalThis.fetch = proxiedFetch;
  }
  return setting;
}

// The line printed when the server starts.
export function proxyNote() {
  const s = setting;
  if (s.mode === "off") return "Proxy: off (set in Settings → Network)";
  if (s.mode === "manual") {
    const p = parseProxy(s.manual);
    return p ? `Using the proxy ${showProxy(p)} (set in Settings → Network)` : "";
  }
  const e = envProxy();
  return e ? `Using your proxy ${showProxy(e)} (from the environment)` : "";
}
