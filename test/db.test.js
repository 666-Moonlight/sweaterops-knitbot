import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createStore, resolveDbPath } from '../src/db.js';

test('resolveDbPath supports directory paths, explicit .db files, and :memory:', () => {
  assert.equal(resolveDbPath(':memory:'), ':memory:');
  assert.equal(resolveDbPath('/tmp/knit-data'), '/tmp/knit-data/sweaterops.db');
  assert.equal(resolveDbPath('/tmp/knit-data/custom.db'), '/tmp/knit-data/custom.db');
});

test('SQLite store persists notes, workflow runs, traces, settings, and wake count across reload', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sweaterops-db-test-'));
  const dbFile = path.join(tmpDir, 'sweaterops.db');

  try {
    // Boot #1
    const store1 = createStore({ dbPath: dbFile, seed: false, recordBoot: true });
    assert.equal(store1.getDiskStats().bootCount, 1);

    const created = store1.createNote({
      title: 'Check Box tax receipts',
      content: 'Sort CSV and PDF invoices before Jan 1',
      kind: 'reminder',
      tags: ['box', 'hackmas'],
    });
    assert.equal(created.title, 'Check Box tax receipts');
    assert.deepEqual(created.tags, ['box', 'hackmas']);

    const updated = store1.updateNote(created.id, { status: 'pinned' });
    assert.equal(updated.status, 'pinned');

    const run = store1.recordWorkflowRun({
      routine: 'sort_box',
      prompt: 'Sort Box Files',
      status: 'completed',
      mode: 'sprites-2',
      summary: 'Sorted 7 items into 3 holiday folders.',
      steps: [{ tool: 'box.listFolderItems', status: 'ok' }],
      latencyMs: 48,
    });
    assert.equal(run.routine, 'sort_box');
    assert.equal(run.steps.length, 1);

    const trace = store1.recordGatewayTrace({
      method: 'GET',
      provider: 'box',
      connectionId: 'conn_box_1',
      path: 'folders/0/items',
      targetUrl: 'http://sprite.internal/v1/gateway/box/conn_box_1/folders/0/items',
      statusCode: 200,
      latencyMs: 22,
      mode: 'sprites-2',
      authHeaderSent: false,
      ok: true,
      summary: 'Box list root',
      responsePreview: { total_count: 7 },
    });
    assert.equal(trace.auth_header_sent, false);

    store1.updateSettings({
      knitMood: 'tinsel-overdrive',
      tackinessLevel: 3,
      snowEnabled: false,
    });
    store1.close();

    // Simulate Sprite sleep & cold wake -> reopen exact same SQLite file on disk
    const store2 = createStore({ dbPath: dbFile, seed: false, recordBoot: true });
    const stats = store2.getDiskStats();
    assert.equal(stats.bootCount, 2);
    assert.equal(stats.persistentDisk, true);
    assert.ok(stats.sizeBytes > 0);
    assert.equal(stats.noteCount, 1);
    assert.equal(stats.runCount, 1);
    assert.equal(stats.traceCount, 1);

    const reloadedNotes = store2.listNotes({ q: 'receipts' });
    assert.equal(reloadedNotes.length, 1);
    assert.equal(reloadedNotes[0].status, 'pinned');
    assert.deepEqual(reloadedNotes[0].tags, ['box', 'hackmas']);

    const reloadedRuns = store2.listWorkflowRuns();
    assert.equal(reloadedRuns.length, 1);
    assert.equal(reloadedRuns[0].summary, 'Sorted 7 items into 3 holiday folders.');

    const traceStats = store2.getTraceStats();
    assert.equal(traceStats.totalCalls, 1);
    assert.equal(traceStats.authHeadersSent, 0);

    const reloadedSettings = store2.getSettings();
    assert.equal(reloadedSettings.knitMood, 'tinsel-overdrive');
    assert.equal(reloadedSettings.tackinessLevel, 3);
    assert.equal(reloadedSettings.snowEnabled, false);

    assert.equal(store2.deleteNote(created.id), true);
    assert.equal(store2.listNotes().length, 0);
    store2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
