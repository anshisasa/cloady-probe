const http = require('http');
const PORT = process.env.PORT || 3000;
const INTERVAL_MS = 5 * 60 * 1000;
const TARGETS = [
  { name: 'nodeseek', url: 'https://www.nodeseek.com/' },
  { name: 'v2ex', url: 'https://www.v2ex.com/' },
  { name: 'linuxdo', url: 'https://linux.do/' }
];
let state = { service: 'cloady-probe', startedAt: new Date().toISOString(), intervalSeconds: 300, lastCheckedAt: null, targets: TARGETS.map(t => ({ ...t, ok: null, status: null, latencyMs: null, checkedAt: null, error: null })) };
async function checkOne(t) {
  const started = Date.now();
  try {
    const res = await fetch(t.url, { redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'user-agent': 'cloady-probe/1.0' } });
    if (res.body) { try { await res.body.cancel(); } catch {} }
    return { ...t, ok: res.status >= 200 && res.status < 400, status: res.status, latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), error: null };
  } catch (e) {
    return { ...t, ok: false, status: null, latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), error: String(e && e.message || e) };
  }
}
let running = false;
async function runChecks() {
  if (running) return;
  running = true;
  try {
    state.targets = await Promise.all(TARGETS.map(checkOne));
    state.lastCheckedAt = new Date().toISOString();
    console.log(state.lastCheckedAt, state.targets.map(t => t.name + ':' + (t.status || t.error)).join(' '));
  } finally { running = false; }
}
const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/' || path === '/status' || path === '/healthz') {
    const body = JSON.stringify({ ...state, uptimeSeconds: Math.round(process.uptime()), now: new Date().toISOString() }, null, 2);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
  } else {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  }
});
server.listen(PORT, () => { console.log('cloady-probe listening on', PORT); runChecks(); setInterval(runChecks, INTERVAL_MS); });
