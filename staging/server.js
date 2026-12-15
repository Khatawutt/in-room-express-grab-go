// STAGING ONLY — local HTTP front for the simulated Apps Script (in-memory queue, nothing persisted).
// node staging/server.js [port]   → http://127.0.0.1:8787/exec
'use strict';
const http = require('http');
const { createRuntime } = require('./gas-runtime');

const STAGING_ID = 'MANA-INROOM-STAGING-SIMULATED';

function createServer(runtime) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true'
    };
    const send = (code, obj) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors)); res.end(JSON.stringify(obj)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    try {
      if (url.pathname === '/exec' && req.method === 'GET') {
        // destination check used by the app before it sends a test order
        if (url.searchParams.get('action') === 'whoami') return send(200, { status: 'success', environment: 'staging', id: STAGING_ID, queue: 'simulated-in-memory' });
        return send(200, runtime.get(Object.fromEntries(url.searchParams)));
      }
      if (url.pathname === '/exec' && req.method === 'POST') {
        let body = '';
        req.on('data', c => { body += c; });
        req.on('end', () => { try { send(200, runtime.post(body)); } catch (e) { send(200, { status: 'error', message: e.message }); } });
        return;
      }
      // test controls (staging only)
      if (url.pathname === '/__staging/clock' && req.method === 'POST') {
        runtime.setClock(url.searchParams.get('at') || null);
        return send(200, { status: 'success', fixedNow: runtime.state.fixedNowMs });
      }
      if (url.pathname === '/__staging/reset' && req.method === 'POST') { runtime.reset(); return send(200, { status: 'success' }); }
      if (url.pathname === '/__staging/queue' && req.method === 'GET') {
        const out = runtime.get({ action: 'getOrders' });
        return send(200, { status: 'success', rows: runtime.rowCount(), orders: out.orders });
      }
      return send(404, { status: 'error', message: 'not found' });
    } catch (e) { return send(500, { status: 'error', message: e.message }); }
  });
}

module.exports = { createServer, STAGING_ID };

if (require.main === module) {
  const port = Number(process.argv[2] || 8787);
  const runtime = createRuntime();
  createServer(runtime).listen(port, '127.0.0.1', () => console.log('STAGING backend (simulated) on http://127.0.0.1:' + port + '/exec'));
}
