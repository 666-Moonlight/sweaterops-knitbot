import assert from 'node:assert/strict';
import test from 'node:test';
import { createSweaterOpsApp } from '../src/app.js';
import { runSecurityAudit } from '../src/security-audit.js';

async function startTestApp(opts = {}) {
  const app = await createSweaterOpsApp({
    dbPath: ':memory:',
    simulatorOnly: true,
    seed: true,
    ...opts,
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { app, baseUrl };
}

test('Security audit inspects env key NAMES only and NEVER reads or leaks values', () => {
  const fakeEnvKeys = ['PATH', 'PORT', 'DATA_DIR', 'GITHUB_TOKEN', 'BOX_ACCESS_TOKEN'];
  const audit = runSecurityAudit({
    envKeys: fakeEnvKeys,
    gatewayStatus: { mode: 'sprites-2', isLive: true, gatewayUrl: 'http://sprite.internal/v1/gateway' },
  });
  assert.equal(audit.valuesInspected, false);
  assert.equal(audit.valuesExposed, 0);
  assert.equal(audit.environment.flaggedSecretKeyCount, 2);
  assert.deepEqual(audit.environment.flaggedSecretKeys, ['BOX_ACCESS_TOKEN', 'GITHUB_TOKEN']);
  assert.equal(audit.passed, false);

  const cleanAudit = runSecurityAudit({
    envKeys: ['PATH', 'PORT', 'DATA_DIR', 'NODE_ENV'],
    gatewayStatus: { mode: 'sprites-2', isLive: true, gatewayUrl: 'http://sprite.internal/v1/gateway' },
  });
  assert.equal(cleanAudit.passed, true);
  assert.equal(cleanAudit.score, 100);
});

test('Full HTTP API works end-to-end across routines, Box/GitHub/Custom connectors, notes CRUD, and audit', async () => {
  const { app, baseUrl } = await startTestApp();

  try {
    // Health & Status
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, 'simulator');

    const statusRes = await fetch(`${baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.connectors.connected.length, 4);
    assert.equal(status.gateway.mode, 'simulator');

    // Security Audit endpoint
    const auditRes = await fetch(`${baseUrl}/api/security-audit`);
    assert.equal(auditRes.status, 200);
    const audit = await auditRes.json();
    assert.equal(audit.valuesInspected, false);
    assert.equal(audit.valuesExposed, 0);
    assert.equal(audit.gatewayCompliance.outboundAuthHeadersSent, 0);

    // Notes CRUD
    const createNoteRes = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Submit Hack-mas Entry',
        content: 'Tag @flydotio with live Sprite demo',
        kind: 'reminder',
        tags: ['hackmas', 'submit'],
      }),
    });
    assert.equal(createNoteRes.status, 201);
    const { note } = await createNoteRes.json();
    assert.equal(note.title, 'Submit Hack-mas Entry');

    const patchNoteRes = await fetch(`${baseUrl}/api/notes/${note.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(patchNoteRes.status, 200);
    assert.equal((await patchNoteRes.json()).note.status, 'done');

    const deleteNoteRes = await fetch(`${baseUrl}/api/notes/${note.id}`, { method: 'DELETE' });
    assert.equal(deleteNoteRes.status, 200);

    // Settings persistence
    const patchSettings = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tackinessLevel: 3, knitMood: 'passive-aggressive-yarn' }),
    });
    assert.equal(patchSettings.status, 200);
    const { settings } = await patchSettings.json();
    assert.equal(settings.tackinessLevel, 3);
    assert.equal(settings.knitMood, 'passive-aggressive-yarn');

    // All 4 One-Click Routines
    for (const routine of ['triage_github', 'sort_box', 'festive_brief', 'zero_secret_audit']) {
      const rRes = await fetch(`${baseUrl}/api/agent/routine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routine }),
      });
      assert.equal(rRes.status, 200, `Routine ${routine} should return 200`);
      const payload = await rRes.json();
      assert.equal(payload.run.routine, routine);
      assert.ok(payload.run.summary.length > 20);
    }

    // Natural-Language Agent Run
    const goalRes = await fetch(`${baseUrl}/api/agent/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Remember to buy extra yarn for Fly Sprites' }),
    });
    assert.equal(goalRes.status, 200);
    const goalData = await goalRes.json();
    assert.equal(goalData.collected.savedNote.kind, 'memory');

    // Box direct endpoints
    const boxItemsRes = await fetch(`${baseUrl}/api/connectors/box/items?folderId=0`);
    assert.equal(boxItemsRes.status, 200);
    const boxItems = await boxItemsRes.json();
    assert.ok(boxItems.entries.length >= 5);

    const boxSearchRes = await fetch(`${baseUrl}/api/connectors/box/search?q=Receipt`);
    assert.equal(boxSearchRes.status, 200);
    const boxSearch = await boxSearchRes.json();
    assert.ok(boxSearch.entries.length >= 1);

    const boxCreateRes = await fetch(`${baseUrl}/api/connectors/box/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Holiday Tax Archive', parentId: '0' }),
    });
    assert.equal(boxCreateRes.status, 201);

    // GitHub direct endpoints
    const ghReposRes = await fetch(`${baseUrl}/api/connectors/github/repos`);
    assert.equal(ghReposRes.status, 200);
    const ghCreateRes = await fetch(`${baseUrl}/api/connectors/github/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: 'hackmas-maker/sweaterops-knitbot-9000',
        title: 'Add more sequins to collar',
      }),
    });
    assert.equal(ghCreateRes.status, 201);

    // Custom API direct endpoint
    const customRes = await fetch(`${baseUrl}/api/connectors/custom/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'custom_api',
        connectionId: 'conn_sim_northpole_01',
        method: 'GET',
        path: 'sleigh/telemetry',
      }),
    });
    assert.equal(customRes.status, 200);
    const customPayload = await customRes.json();
    assert.equal(customPayload.data.telemetry.secrets_inside_sprite, 0);

    // Traces logged with 0 auth headers
    const tracesRes = await fetch(`${baseUrl}/api/traces`);
    assert.equal(tracesRes.status, 200);
    const tracesPayload = await tracesRes.json();
    assert.ok(tracesPayload.traces.length >= 8);
    assert.equal(tracesPayload.stats.authHeadersSent, 0);

    // Fetch Metadata blocks cross-site API requests
    const csrfRes = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
        'Sec-Fetch-Mode': 'cors',
      },
      body: JSON.stringify({ title: 'Should be blocked' }),
    });
    assert.equal(csrfRes.status, 403);
  } finally {
    await app.close();
  }
});
