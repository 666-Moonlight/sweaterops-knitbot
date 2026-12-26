import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAgent, KNIT_MOODS } from './agent.js';
import { createConnectorHandlers } from './connectors.js';
import { createStore } from './db.js';
import { createGatewayClient } from './gateway.js';
import { runSecurityAudit } from './security-audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const MAX_BODY_BYTES = 128 * 1024;

function applySecurityHeaders(res, isHtml = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Vary', 'Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site');

  if (isHtml) {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "require-trusted-types-for 'script'",
      ].join('; ')
    );
  }
}

function sendJson(res, statusCode, payload) {
  applySecurityHeaders(res, false);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Request body exceeds 128 KB limit');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') {
      const err = new Error('JSON body must be an object');
      err.statusCode = 400;
      throw err;
    }
    return parsed;
  } catch (err) {
    if (err.statusCode) throw err;
    const parseErr = new Error('Invalid JSON request body');
    parseErr.statusCode = 400;
    throw parseErr;
  }
}

function isFetchMetadataBlocked(req, pathname) {
  const site = req.headers['sec-fetch-site'];
  if (!site) return false; // CLI, curl, test runners, legacy clients
  if (site === 'same-origin' || site === 'none') return false;
  if (req.method === 'GET' && !pathname.startsWith('/api/') && req.headers['sec-fetch-mode'] === 'navigate') {
    return false;
  }
  return site === 'cross-site';
}

export async function createSweaterOpsApp({
  store: injectedStore,
  dbPath,
  dataDir,
  seed = true,
  recordBoot = true,
  customGatewayUrl = process.env.SPRITES_GATEWAY_URL,
  simulatorOnly = process.env.SPRITES_SIMULATOR_ONLY === '1',
  skipRemoteProbe = process.env.SPRITES_SKIP_REMOTE_PROBE === '1',
  probeTimeoutMs = 1200,
  requestTimeoutMs = 15000,
  fetchImpl = fetch,
  publicDir = DEFAULT_PUBLIC_DIR,
} = {}) {
  const store = injectedStore || createStore({ dbPath, dataDir, seed, recordBoot });
  const ownsStore = !injectedStore;

  const gateway = createGatewayClient({
    store,
    customGatewayUrl,
    simulatorOnly,
    skipRemoteProbe,
    probeTimeoutMs,
    requestTimeoutMs,
    fetchImpl,
  });

  await gateway.detectAndDiscover({ logTrace: true });
  const connectors = createConnectorHandlers({ gateway });
  const agent = createAgent({ store, gateway, connectors });

  async function serveStatic(req, res, pathname) {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const normalized = path.normalize(rel);
    if (normalized.startsWith('..') || path.isAbsolute(normalized)) {
      return sendJson(res, 403, { error: 'Forbidden path' });
    }
    const filePath = path.join(publicDir, normalized);
    if (!filePath.startsWith(publicDir)) {
      return sendJson(res, 403, { error: 'Forbidden path' });
    }

    try {
      const content = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const isHtml = ext === '.html';
      applySecurityHeaders(res, isHtml);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': content.length,
        'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=300',
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (err) {
      if (err.code === 'ENOENT') {
        return sendJson(res, 404, { error: 'Not found' });
      }
      return sendJson(res, 500, { error: 'Failed to serve static asset' });
    }
  }

  async function handleRequest(req, res) {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    if (isFetchMetadataBlocked(req, pathname)) {
      return sendJson(res, 403, { error: 'Cross-site request blocked by Fetch Metadata policy' });
    }

    try {
      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        const disk = store.getDiskStats();
        const gw = gateway.getStatus();
        return sendJson(res, 200, {
          ok: true,
          service: 'sweaterops-knitbot-9000',
          version: '1.0.0',
          mode: gw.mode,
          isLiveGateway: gw.isLive,
          bootCount: disk.bootCount,
          uptimeSeconds: Math.round(process.uptime()),
        });
      }

      // Unified Dashboard Status
      if (method === 'GET' && pathname === '/api/status') {
        const discovered = gateway.getDiscoveredConnectors();
        const settings = store.getSettings();
        const disk = store.getDiskStats();
        const traceStats = store.getTraceStats();
        const audit = runSecurityAudit({ store, gatewayStatus: discovered.status });
        return sendJson(res, 200, {
          gateway: discovered.status,
          connectors: {
            connected: discovered.connected,
            available: discovered.available,
          },
          settings,
          disk,
          traceStats,
          audit,
          moods: Object.entries(KNIT_MOODS).map(([id, m]) => ({ id, label: m.label })),
        });
      }

      // Connector Discovery
      if (method === 'GET' && pathname === '/api/connectors') {
        return sendJson(res, 200, gateway.getDiscoveredConnectors());
      }

      if (method === 'POST' && pathname === '/api/gateway/refresh') {
        const refreshed = await gateway.detectAndDiscover({ logTrace: true });
        return sendJson(res, 200, refreshed);
      }

      // Zero-Secret Security Audit (env key NAMES only, NEVER values)
      if (method === 'GET' && pathname === '/api/security-audit') {
        const audit = runSecurityAudit({
          store,
          gatewayStatus: gateway.getStatus(),
        });
        return sendJson(res, 200, audit);
      }

      // Gateway Trace Log
      if (method === 'GET' && pathname === '/api/traces') {
        const limit = Number(url.searchParams.get('limit')) || 50;
        return sendJson(res, 200, {
          traces: store.listGatewayTraces(limit),
          stats: store.getTraceStats(),
        });
      }

      // Persistent Settings (Tackiness Dial, Knit-Mood, Snow/Lights, Model)
      if (method === 'GET' && pathname === '/api/settings') {
        return sendJson(res, 200, {
          settings: store.getSettings(),
          moods: Object.entries(KNIT_MOODS).map(([id, m]) => ({ id, label: m.label })),
        });
      }
      if ((method === 'PATCH' || method === 'PUT') && pathname === '/api/settings') {
        const body = await readJsonBody(req);
        const settings = store.updateSettings(body);
        return sendJson(res, 200, { settings });
      }

      // Personal Task & Memory Ledger CRUD
      if (method === 'GET' && pathname === '/api/notes') {
        const notes = store.listNotes({
          limit: Number(url.searchParams.get('limit')) || 100,
          kind: url.searchParams.get('kind') || undefined,
          status: url.searchParams.get('status') || undefined,
          q: url.searchParams.get('q') || undefined,
        });
        return sendJson(res, 200, { notes, disk: store.getDiskStats() });
      }
      if (method === 'POST' && pathname === '/api/notes') {
        const body = await readJsonBody(req);
        const note = store.createNote(body);
        return sendJson(res, 201, { note, disk: store.getDiskStats() });
      }
      const noteIdMatch = pathname.match(/^\/api\/notes\/(\d+)$/);
      if (noteIdMatch) {
        const noteId = Number(noteIdMatch[1]);
        if (method === 'GET') {
          const note = store.getNote(noteId);
          return note ? sendJson(res, 200, { note }) : sendJson(res, 404, { error: 'Note not found' });
        }
        if (method === 'PATCH' || method === 'PUT') {
          const body = await readJsonBody(req);
          const note = store.updateNote(noteId, body);
          return note
            ? sendJson(res, 200, { note, disk: store.getDiskStats() })
            : sendJson(res, 404, { error: 'Note not found' });
        }
        if (method === 'DELETE') {
          const deleted = store.deleteNote(noteId);
          return deleted
            ? sendJson(res, 200, { deleted: true, id: noteId, disk: store.getDiskStats() })
            : sendJson(res, 404, { error: 'Note not found' });
        }
      }

      // Workflow Runs History
      if (method === 'GET' && pathname === '/api/runs') {
        const limit = Number(url.searchParams.get('limit')) || 25;
        return sendJson(res, 200, { runs: store.listWorkflowRuns(limit) });
      }

      // Agent One-Click Routines
      if (method === 'POST' && pathname === '/api/agent/routine') {
        const body = await readJsonBody(req);
        const result = await agent.runRoutine(body.routine, body.params || {});
        return sendJson(res, 200, result);
      }

      // Agent Natural-Language Goal Console
      if (method === 'POST' && pathname === '/api/agent/run') {
        const body = await readJsonBody(req);
        const result = await agent.runGoal(body.prompt);
        return sendJson(res, 200, result);
      }

      // Direct Connector Actions: GitHub
      if (method === 'GET' && pathname === '/api/connectors/github/repos') {
        const result = await connectors.githubListRepos({
          connectionId: url.searchParams.get('connectionId') || undefined,
          perPage: Number(url.searchParams.get('perPage')) || 10,
        });
        return sendJson(res, result.ok ? 200 : result.status || 502, result);
      }
      if (method === 'GET' && pathname === '/api/connectors/github/issues') {
        const result = await connectors.githubListIssues({
          connectionId: url.searchParams.get('connectionId') || undefined,
          repo: url.searchParams.get('repo') || undefined,
          perPage: Number(url.searchParams.get('perPage')) || 15,
        });
        return sendJson(res, result.ok ? 200 : result.status || 502, result);
      }
      if (method === 'POST' && pathname === '/api/connectors/github/issues') {
        const body = await readJsonBody(req);
        const result = await connectors.githubCreateIssue(body);
        return sendJson(res, result.ok ? 201 : result.status || 502, result);
      }

      // Direct Connector Actions: Box
      if (method === 'GET' && pathname === '/api/connectors/box/items') {
        const result = await connectors.boxListFolderItems({
          connectionId: url.searchParams.get('connectionId') || undefined,
          folderId: url.searchParams.get('folderId') || '0',
          limit: Number(url.searchParams.get('limit')) || 30,
        });
        return sendJson(res, result.ok ? 200 : result.status || 502, result);
      }
      if (method === 'GET' && pathname === '/api/connectors/box/search') {
        const result = await connectors.boxSearchFiles({
          connectionId: url.searchParams.get('connectionId') || undefined,
          query: url.searchParams.get('q') || url.searchParams.get('query') || '',
          limit: Number(url.searchParams.get('limit')) || 20,
        });
        return sendJson(res, result.ok ? 200 : result.status || 502, result);
      }
      if (method === 'POST' && pathname === '/api/connectors/box/folders') {
        const body = await readJsonBody(req);
        const result = await connectors.boxCreateFolder(body);
        return sendJson(res, result.ok ? 201 : result.status || 502, result);
      }

      // Direct Connector Actions: Generic Custom API
      if (method === 'POST' && pathname === '/api/connectors/custom/call') {
        const body = await readJsonBody(req);
        const result = await connectors.callCustomApi(body);
        return sendJson(res, result.ok ? 200 : result.status || 502, result);
      }

      // Static frontend routes
      if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/')) {
        return await serveStatic(req, res, pathname);
      }

      return sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
    } catch (err) {
      const code = err?.statusCode || (err instanceof Error && /required|invalid|format|forbidden|must be/i.test(err.message) ? 400 : 500);
      return sendJson(res, code, {
        error: err?.message || 'Internal server error',
      });
    }
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err?.message || 'Unexpected server error' });
      }
    });
  });

  async function close() {
    await new Promise((resolve) => {
      if (server.listening) {
        server.close(() => resolve());
      } else {
        resolve();
      }
    });
    if (ownsStore) {
      store.close();
    }
  }

  return {
    server,
    store,
    gateway,
    connectors,
    agent,
    close,
  };
}
