import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_SETTINGS = {
  knitMood: 'cozy-cocoa',
  tackinessLevel: '2',
  snowEnabled: 'true',
  lightsEnabled: 'true',
  openrouterModel: 'openai/gpt-4o-mini',
  ownerName: 'Hack-mas Maker',
};

const VALID_NOTE_KINDS = new Set(['note', 'reminder', 'memory', 'brief']);
const VALID_NOTE_STATUSES = new Set(['open', 'done', 'pinned']);

export function resolveDbPath(dataDirInput) {
  if (!dataDirInput || dataDirInput === ':memory:') {
    return dataDirInput === ':memory:'
      ? ':memory:'
      : path.resolve(process.cwd(), 'data', 'sweaterops.db');
  }
  const trimmed = String(dataDirInput).trim();
  if (trimmed.endsWith('.db') || trimmed.endsWith('.sqlite') || trimmed.endsWith('.sqlite3')) {
    return path.resolve(trimmed);
  }
  return path.resolve(trimmed, 'sweaterops.db');
}

function normalizeRow(row) {
  if (!row) return null;
  return { ...row };
}

function parseJsonSafe(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function createStore({ dbPath, dataDir, seed = true, recordBoot = true } = {}) {
  const resolvedPath = dbPath || resolveDbPath(dataDir ?? process.env.DATA_DIR);

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  if (resolvedPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'note',
      status TEXT NOT NULL DEFAULT 'open',
      tags TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workflow_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      routine TEXT NOT NULL,
      prompt TEXT NOT NULL,
      status TEXT NOT NULL,
      mode TEXT NOT NULL,
      summary TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gateway_traces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT NOT NULL,
      provider TEXT NOT NULL,
      connection_id TEXT NOT NULL,
      path TEXT NOT NULL,
      target_url TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL,
      auth_header_sent INTEGER NOT NULL DEFAULT 0,
      ok INTEGER NOT NULL DEFAULT 1,
      summary TEXT NOT NULL DEFAULT '',
      response_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const nowIso = () => new Date().toISOString();

  const stmtGetState = db.prepare('SELECT key, value, updated_at FROM agent_state WHERE key = ?');
  const stmtAllState = db.prepare('SELECT key, value, updated_at FROM agent_state');
  const stmtUpsertState = db.prepare(`
    INSERT INTO agent_state (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  function getState(key, fallback = null) {
    const row = normalizeRow(stmtGetState.get(key));
    return row ? row.value : fallback;
  }

  function setState(key, value) {
    const ts = nowIso();
    stmtUpsertState.run(String(key), String(value), ts);
    return { key: String(key), value: String(value), updated_at: ts };
  }

  function getSettings() {
    const rows = stmtAllState.all().map(normalizeRow);
    const map = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return {
      knitMood: map.knitMood,
      tackinessLevel: Number(map.tackinessLevel) || 2,
      snowEnabled: map.snowEnabled !== 'false',
      lightsEnabled: map.lightsEnabled !== 'false',
      openrouterModel: map.openrouterModel || DEFAULT_SETTINGS.openrouterModel,
      ownerName: map.ownerName || DEFAULT_SETTINGS.ownerName,
      bootCount: Number(map.boot_count) || 0,
      lastBootAt: map.last_boot_at || null,
    };
  }

  function updateSettings(patch = {}) {
    const allowed = {
      knitMood: (v) => String(v).slice(0, 40),
      tackinessLevel: (v) => String(Math.min(3, Math.max(1, Number(v) || 2))),
      snowEnabled: (v) => (v === true || v === 'true' ? 'true' : 'false'),
      lightsEnabled: (v) => (v === true || v === 'true' ? 'true' : 'false'),
      openrouterModel: (v) => String(v).trim().slice(0, 100) || DEFAULT_SETTINGS.openrouterModel,
      ownerName: (v) => String(v).trim().slice(0, 60) || DEFAULT_SETTINGS.ownerName,
    };
    for (const [k, normalize] of Object.entries(allowed)) {
      if (Object.hasOwn(patch, k) && patch[k] !== undefined) {
        setState(k, normalize(patch[k]));
      }
    }
    return getSettings();
  }

  // Initialize default settings without overwriting persisted ones
  for (const [key, val] of Object.entries(DEFAULT_SETTINGS)) {
    if (getState(key) === null) {
      setState(key, val);
    }
  }

  if (recordBoot) {
    const prevBoots = Number(getState('boot_count', '0')) || 0;
    setState('boot_count', String(prevBoots + 1));
    setState('last_boot_at', nowIso());
  }

  // Notes / Personal Task & Memory Ledger
  const stmtListNotes = db.prepare(`
    SELECT id, title, content, kind, status, tags, created_at, updated_at
    FROM notes
    ORDER BY
      CASE status WHEN 'pinned' THEN 0 WHEN 'open' THEN 1 ELSE 2 END,
      id DESC
    LIMIT ?
  `);
  const stmtGetNote = db.prepare(
    'SELECT id, title, content, kind, status, tags, created_at, updated_at FROM notes WHERE id = ?'
  );
  const stmtInsertNote = db.prepare(`
    INSERT INTO notes (title, content, kind, status, tags, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const stmtUpdateNote = db.prepare(`
    UPDATE notes
    SET title = ?, content = ?, kind = ?, status = ?, tags = ?, updated_at = ?
    WHERE id = ?
  `);
  const stmtDeleteNote = db.prepare('DELETE FROM notes WHERE id = ?');
  const stmtCountNotes = db.prepare('SELECT COUNT(*) AS count FROM notes');

  function formatNote(row) {
    const clean = normalizeRow(row);
    if (!clean) return null;
    return {
      ...clean,
      tags: parseJsonSafe(clean.tags, []),
    };
  }

  function listNotes({ limit = 100, kind, status, q } = {}) {
    const max = Math.min(200, Math.max(1, Number(limit) || 100));
    let rows = stmtListNotes.all(max).map(formatNote);
    if (kind && VALID_NOTE_KINDS.has(kind)) {
      rows = rows.filter((r) => r.kind === kind);
    }
    if (status && VALID_NOTE_STATUSES.has(status)) {
      rows = rows.filter((r) => r.status === status);
    }
    if (q && String(q).trim()) {
      const needle = String(q).trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.title.toLowerCase().includes(needle) ||
          r.content.toLowerCase().includes(needle) ||
          r.tags.some((t) => String(t).toLowerCase().includes(needle))
      );
    }
    return rows;
  }

  function getNote(id) {
    return formatNote(stmtGetNote.get(Number(id)));
  }

  function createNote({ title, content, kind = 'note', status = 'open', tags = [] }) {
    const cleanTitle = String(title || '').trim().slice(0, 140);
    const cleanContent = String(content || '').trim().slice(0, 4000);
    if (!cleanTitle) {
      throw new Error('Note title is required');
    }
    const safeKind = VALID_NOTE_KINDS.has(kind) ? kind : 'note';
    const safeStatus = VALID_NOTE_STATUSES.has(status) ? status : 'open';
    const safeTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 10)
      : String(tags || '')
          .split(',')
          .map((t) => t.trim().slice(0, 32))
          .filter(Boolean)
          .slice(0, 10);

    const ts = nowIso();
    const res = stmtInsertNote.run(
      cleanTitle,
      cleanContent,
      safeKind,
      safeStatus,
      JSON.stringify(safeTags),
      ts,
      ts
    );
    return getNote(res.lastInsertRowid);
  }

  function updateNote(id, patch = {}) {
    const existing = getNote(id);
    if (!existing) return null;

    const title =
      patch.title !== undefined
        ? String(patch.title).trim().slice(0, 140) || existing.title
        : existing.title;
    const content =
      patch.content !== undefined
        ? String(patch.content).trim().slice(0, 4000)
        : existing.content;
    const kind =
      patch.kind !== undefined && VALID_NOTE_KINDS.has(patch.kind) ? patch.kind : existing.kind;
    const status =
      patch.status !== undefined && VALID_NOTE_STATUSES.has(patch.status)
        ? patch.status
        : existing.status;
    let tags = existing.tags;
    if (patch.tags !== undefined) {
      tags = Array.isArray(patch.tags)
        ? patch.tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 10)
        : String(patch.tags)
            .split(',')
            .map((t) => t.trim().slice(0, 32))
            .filter(Boolean)
            .slice(0, 10);
    }

    const ts = nowIso();
    stmtUpdateNote.run(title, content, kind, status, JSON.stringify(tags), ts, Number(id));
    return getNote(id);
  }

  function deleteNote(id) {
    const res = stmtDeleteNote.run(Number(id));
    return res.changes > 0;
  }

  // Seed friendly Hack-mas starter notes if database is brand new
  if (seed && Number(normalizeRow(stmtCountNotes.get()).count) === 0) {
    createNote({
      title: 'Welcome to SweaterOps on Fly.io Sprites 2',
      content:
        'This SQLite ledger lives right on the Sprite durable root disk. When your Sprite suspends or sleeps after idle timeout and wakes back up, every note, brief, and gateway audit trace stays stitched intact.',
      kind: 'memory',
      status: 'pinned',
      tags: ['sprites-2', 'persistence', 'hackmas'],
    });
    createNote({
      title: 'Attach GitHub, Box, and Managed OpenRouter Connectors',
      content:
        'Open your Fly.io org Connectors dashboard and grant this Sprite access. Zero API keys or OAuth tokens ever enter the Sprite filesystem or environment.',
      kind: 'reminder',
      status: 'open',
      tags: ['zero-secret', 'box', 'github'],
    });
  }

  // Workflow Runs
  const stmtInsertRun = db.prepare(`
    INSERT INTO workflow_runs (routine, prompt, status, mode, summary, steps_json, latency_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const stmtListRuns = db.prepare(`
    SELECT id, routine, prompt, status, mode, summary, steps_json, latency_ms, created_at
    FROM workflow_runs
    ORDER BY id DESC
    LIMIT ?
  `);
  const stmtGetRun = db.prepare(`
    SELECT id, routine, prompt, status, mode, summary, steps_json, latency_ms, created_at
    FROM workflow_runs
    WHERE id = ?
  `);
  const stmtCountRuns = db.prepare('SELECT COUNT(*) AS count FROM workflow_runs');

  function formatRun(row) {
    const clean = normalizeRow(row);
    if (!clean) return null;
    return {
      id: clean.id,
      routine: clean.routine,
      prompt: clean.prompt,
      status: clean.status,
      mode: clean.mode,
      summary: clean.summary,
      steps: parseJsonSafe(clean.steps_json, []),
      latency_ms: clean.latency_ms,
      created_at: clean.created_at,
    };
  }

  function recordWorkflowRun({
    routine,
    prompt,
    status = 'completed',
    mode = 'simulator',
    summary = '',
    steps = [],
    latencyMs = 0,
  }) {
    const ts = nowIso();
    const res = stmtInsertRun.run(
      String(routine || 'custom_goal').slice(0, 64),
      String(prompt || '').slice(0, 1000),
      String(status || 'completed').slice(0, 32),
      String(mode || 'simulator').slice(0, 32),
      String(summary || '').slice(0, 4000),
      JSON.stringify(steps),
      Math.max(0, Math.round(Number(latencyMs) || 0)),
      ts
    );
    return formatRun(stmtGetRun.get(res.lastInsertRowid));
  }

  function listWorkflowRuns(limit = 25) {
    const max = Math.min(100, Math.max(1, Number(limit) || 25));
    return stmtListRuns.all(max).map(formatRun);
  }

  // Gateway Traces
  const stmtInsertTrace = db.prepare(`
    INSERT INTO gateway_traces
      (method, provider, connection_id, path, target_url, status_code, latency_ms, mode, auth_header_sent, ok, summary, response_preview, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const stmtListTraces = db.prepare(`
    SELECT id, method, provider, connection_id, path, target_url, status_code, latency_ms, mode, auth_header_sent, ok, summary, response_preview, created_at
    FROM gateway_traces
    ORDER BY id DESC
    LIMIT ?
  `);
  const stmtTraceStats = db.prepare(`
    SELECT
      COUNT(*) AS total_calls,
      SUM(CASE WHEN auth_header_sent = 1 THEN 1 ELSE 0 END) AS auth_headers_sent,
      SUM(CASE WHEN ok = 1 THEN 1 ELSE 0 END) AS successful_calls,
      AVG(latency_ms) AS avg_latency_ms
    FROM gateway_traces
  `);
  const stmtTraceProviders = db.prepare(`
    SELECT provider, COUNT(*) AS calls
    FROM gateway_traces
    GROUP BY provider
    ORDER BY calls DESC
  `);

  function formatTrace(row) {
    const clean = normalizeRow(row);
    if (!clean) return null;
    return {
      ...clean,
      auth_header_sent: Boolean(clean.auth_header_sent),
      ok: Boolean(clean.ok),
    };
  }

  function recordGatewayTrace({
    method,
    provider,
    connectionId,
    path: reqPath,
    targetUrl,
    statusCode,
    latencyMs = 0,
    mode = 'simulator',
    authHeaderSent = false,
    ok = true,
    summary = '',
    responsePreview = '',
  }) {
    const ts = nowIso();
    const previewStr =
      typeof responsePreview === 'string'
        ? responsePreview.slice(0, 1500)
        : JSON.stringify(responsePreview ?? '').slice(0, 1500);
    const res = stmtInsertTrace.run(
      String(method || 'GET').toUpperCase().slice(0, 16),
      String(provider || 'gateway').slice(0, 64),
      String(connectionId || '-').slice(0, 128),
      String(reqPath || '/').slice(0, 500),
      String(targetUrl || '').slice(0, 1000),
      Number(statusCode) || 0,
      Math.max(0, Math.round(Number(latencyMs) || 0)),
      String(mode || 'simulator').slice(0, 32),
      authHeaderSent ? 1 : 0,
      ok ? 1 : 0,
      String(summary || '').slice(0, 300),
      previewStr,
      ts
    );
    const row = db
      .prepare('SELECT * FROM gateway_traces WHERE id = ?')
      .get(res.lastInsertRowid);
    return formatTrace(row);
  }

  function listGatewayTraces(limit = 50) {
    const max = Math.min(200, Math.max(1, Number(limit) || 50));
    return stmtListTraces.all(max).map(formatTrace);
  }

  function getTraceStats() {
    const stats = normalizeRow(stmtTraceStats.get()) || {};
    const providers = stmtTraceProviders.all().map(normalizeRow);
    return {
      totalCalls: Number(stats.total_calls) || 0,
      authHeadersSent: Number(stats.auth_headers_sent) || 0,
      successfulCalls: Number(stats.successful_calls) || 0,
      avgLatencyMs: Math.round(Number(stats.avg_latency_ms) || 0),
      byProvider: providers,
    };
  }

  function getDiskStats() {
    let sizeBytes = 0;
    if (resolvedPath !== ':memory:') {
      try {
        sizeBytes = fs.statSync(resolvedPath).size;
      } catch {
        sizeBytes = 0;
      }
    }
    const noteCount = Number(normalizeRow(stmtCountNotes.get()).count) || 0;
    const runCount = Number(normalizeRow(stmtCountRuns.get()).count) || 0;
    const traceStats = getTraceStats();
    const settings = getSettings();

    return {
      dbPath: resolvedPath,
      persistentDisk: resolvedPath !== ':memory:',
      sizeBytes,
      noteCount,
      runCount,
      traceCount: traceStats.totalCalls,
      bootCount: settings.bootCount,
      lastBootAt: settings.lastBootAt,
    };
  }

  function close() {
    db.close();
  }

  return {
    dbPath: resolvedPath,
    getState,
    setState,
    getSettings,
    updateSettings,
    listNotes,
    getNote,
    createNote,
    updateNote,
    deleteNote,
    recordWorkflowRun,
    listWorkflowRuns,
    recordGatewayTrace,
    listGatewayTraces,
    getTraceStats,
    getDiskStats,
    close,
  };
}
