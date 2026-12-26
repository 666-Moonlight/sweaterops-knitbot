import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createConnectorHandlers } from '../src/connectors.js';
import { createStore } from '../src/db.js';
import {
  createGatewayClient,
  normalizeGatewayList,
  sanitizeOutboundHeaders,
  sanitizeRelativePath,
} from '../src/gateway.js';

function createMockSpritesGateway() {
  const capturedRequests = [];

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    let parsedBody = null;
    try {
      parsedBody = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsedBody = rawBody;
    }

    capturedRequests.push({
      method: req.method,
      url: req.url,
      headers: { ...req.headers },
      body: parsedBody,
    });

    const address = server.address();
    const base = `http://127.0.0.1:${address.port}/v1/gateway`;

    const reply = (status, data) => {
      const text = JSON.stringify(data);
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(text),
      });
      res.end(text);
    };

    if (req.method === 'GET' && req.url === '/v1/gateway/list') {
      return reply(200, {
        connected: [
          {
            provider: 'github',
            connection_id: 'conn_gh_live',
            name: 'GitHub OAuth',
            gateway_base_url: `${base}/github/conn_gh_live`,
            scopes: ['repo'],
          },
          {
            provider: 'box',
            connection_id: 'conn_box_live',
            name: 'Box Enterprise',
            gateway_base_url: `${base}/box/conn_box_live`,
            scopes: ['root_readwrite'],
          },
          {
            provider: 'openrouter',
            connection_id: 'conn_or_managed',
            name: 'OpenRouter Managed',
            gateway_base_url: `${base}/openrouter/conn_or_managed`,
            managed: true,
          },
          {
            provider: 'custom_api',
            connection_id: 'conn_custom_sleigh',
            name: 'Sleigh Ops Custom API',
            gateway_base_url: `${base}/custom_api/conn_custom_sleigh`,
            custom: true,
          },
        ],
        available: [
          {
            provider: 'slack',
            name: 'Slack',
            setup_url: 'https://fly.io/dashboard',
          },
        ],
      });
    }

    if (req.url.startsWith('/v1/gateway/github/conn_gh_live/user/repos')) {
      return reply(200, [
        {
          id: 1,
          name: 'sweaterops',
          full_name: 'acme/sweaterops',
          language: 'JavaScript',
          stargazers_count: 99,
          open_issues_count: 2,
        },
      ]);
    }

    if (req.url.startsWith('/v1/gateway/github/conn_gh_live/repos/acme/sweaterops/issues')) {
      if (req.method === 'POST') {
        return reply(201, {
          id: 777,
          number: 42,
          title: parsedBody.title,
          body: parsedBody.body,
          state: 'open',
        });
      }
      return reply(200, [
        {
          id: 700,
          number: 41,
          title: 'Ship zero-secret Box triage',
          state: 'open',
          labels: [{ name: 'box-prize' }],
          user: { login: 'knitbot' },
        },
      ]);
    }

    if (req.url.startsWith('/v1/gateway/box/conn_box_live/2.0/folders/0/items')) {
      return reply(200, {
        total_count: 2,
        entries: [
          { id: 'f1', type: 'file', name: 'Q4-Receipt.csv', size: 1024 },
          { id: 'd1', type: 'folder', name: 'Hack-mas Docs', size: 0 },
        ],
      });
    }

    if (req.url.startsWith('/v1/gateway/box/conn_box_live/2.0/search')) {
      return reply(200, {
        total_count: 1,
        entries: [{ id: 'f1', type: 'file', name: 'Q4-Receipt.csv', size: 1024 }],
      });
    }

    if (req.url === '/v1/gateway/box/conn_box_live/2.0/folders' && req.method === 'POST') {
      return reply(201, {
        id: 'd99',
        type: 'folder',
        name: parsedBody.name,
        parent: parsedBody.parent,
      });
    }

    if (req.url === '/v1/gateway/openrouter/conn_or_managed/chat/completions' && req.method === 'POST') {
      return reply(200, {
        id: 'chatcmpl-live-1',
        model: parsedBody.model,
        choices: [
          {
            message: {
              role: 'assistant',
              content: 'Festive live synthesis from mock OpenRouter gateway!',
            },
          },
        ],
      });
    }

    if (req.url === '/v1/gateway/custom_api/conn_custom_sleigh/v1/ping' && req.method === 'POST') {
      return reply(200, { pong: true, received: parsedBody });
    }

    return reply(404, { error: `Unhandled mock gateway route: ${req.method} ${req.url}` });
  });

  return { server, capturedRequests };
}

test('sanitizeOutboundHeaders strips all forbidden auth headers and sanitizeRelativePath blocks traversal', () => {
  const { headers, strippedAuthAttempt } = sanitizeOutboundHeaders({
    Authorization: 'Bearer should-never-leave-sprite',
    'X-Api-Key': 'sk-secret',
    Accept: 'application/json',
  });
  assert.equal(strippedAuthAttempt, true);
  assert.equal(headers.Authorization, undefined);
  assert.equal(headers['X-Api-Key'], undefined);
  assert.equal(headers.Accept, 'application/json');

  assert.equal(sanitizeRelativePath('/folders/0/items?limit=10'), 'folders/0/items?limit=10');
  assert.throws(() => sanitizeRelativePath('https://evil.example/steal'), /Absolute URLs/);
  assert.throws(() => sanitizeRelativePath('../etc/passwd'), /Path traversal/);
});

test('normalizeGatewayList handles multiple gateway response envelopes', () => {
  const fromArray = normalizeGatewayList(
    [{ provider: 'github', connection_id: 'c1', name: 'GH' }],
    'http://sprite.internal/v1/gateway'
  );
  assert.equal(fromArray.connected.length, 1);
  assert.equal(
    fromArray.connected[0].gateway_base_url,
    'http://sprite.internal/v1/gateway/github/c1'
  );
});

test('Mock Sprites 2 Gateway routes GitHub, Box, OpenRouter, and Custom API with ZERO Authorization headers', async () => {
  const { server, capturedRequests } = createMockSpritesGateway();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const gatewayUrl = `http://127.0.0.1:${port}/v1/gateway`;

  const store = createStore({ dbPath: ':memory:', seed: false });
  try {
    const gateway = createGatewayClient({
      store,
      customGatewayUrl: gatewayUrl,
      skipRemoteProbe: true,
    });
    const discovered = await gateway.detectAndDiscover();
    assert.equal(discovered.status.isLive, true);
    assert.equal(discovered.connected.length, 4);
    assert.equal(discovered.available.length, 1);

    const connectors = createConnectorHandlers({ gateway });

    // GitHub list repos & create issue
    const reposRes = await connectors.githubListRepos();
    assert.equal(reposRes.ok, true);
    assert.equal(reposRes.repos[0].full_name, 'acme/sweaterops');

    const issueRes = await connectors.githubCreateIssue({
      repo: 'acme/sweaterops',
      title: 'Test Zero-Secret Issue',
      body: 'No token in request',
    });
    assert.equal(issueRes.ok, true);
    assert.equal(issueRes.data.number, 42);

    // Box list, search, and create folder
    const boxList = await connectors.boxListFolderItems({ folderId: '0' });
    assert.equal(boxList.ok, true);
    assert.equal(boxList.entries.length, 2);
    assert.equal(boxList.analysis.groups.financeAndReceipts.length, 1);

    const boxSearch = await connectors.boxSearchFiles({ query: 'Receipt' });
    assert.equal(boxSearch.ok, true);
    assert.equal(boxSearch.entries.length, 1);

    const boxFolder = await connectors.boxCreateFolder({ name: 'Receipts 2026', parentId: '0' });
    assert.equal(boxFolder.ok, true);
    assert.equal(boxFolder.data.id, 'd99');

    // Managed OpenRouter chat completion
    const orRes = await connectors.openrouterChat({
      model: 'openai/gpt-4o-mini',
      messages: [{ role: 'user', content: 'Say hi' }],
    });
    assert.equal(orRes.ok, true);
    assert.match(orRes.content, /Festive live synthesis/);

    // Custom API POST
    const customRes = await connectors.callCustomApi({
      provider: 'custom_api',
      connectionId: 'conn_custom_sleigh',
      method: 'POST',
      path: 'v1/ping',
      body: { cocoa: 'hot' },
    });
    assert.equal(customRes.ok, true);
    assert.equal(customRes.data.pong, true);

    // Explicitly try smuggling an Authorization header through callConnector and prove it is stripped
    await gateway.callConnector({
      provider: 'github',
      connectionId: 'conn_gh_live',
      path: 'user/repos',
      headers: { Authorization: 'Bearer ghp_fake_secret_must_be_stripped' },
    });

    // Verify EVERY single request received by Mock Gateway had NO Authorization or X-Api-Key header!
    assert.ok(capturedRequests.length >= 9);
    for (const req of capturedRequests) {
      assert.equal(
        req.headers.authorization,
        undefined,
        `Authorization header leaked on ${req.method} ${req.url}`
      );
      assert.equal(
        req.headers['x-api-key'],
        undefined,
        `X-Api-Key header leaked on ${req.method} ${req.url}`
      );
    }

    // Verify SQLite trace log recorded zero auth headers
    const stats = store.getTraceStats();
    assert.equal(stats.authHeadersSent, 0);
    assert.ok(stats.totalCalls >= 9);
  } finally {
    store.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Gateway falls back honestly to Local Sandbox Simulator when off-Sprite', async () => {
  const store = createStore({ dbPath: ':memory:', seed: false });
  try {
    const gateway = createGatewayClient({
      store,
      simulatorOnly: true,
    });
    const discovered = await gateway.detectAndDiscover();
    assert.equal(discovered.status.mode, 'simulator');
    assert.equal(discovered.status.isLive, false);
    assert.equal(discovered.connected.length, 4);

    const connectors = createConnectorHandlers({ gateway });
    const boxRes = await connectors.boxListFolderItems({ folderId: '0' });
    assert.equal(boxRes.simulated, true);
    assert.ok(boxRes.entries.length >= 5);
  } finally {
    store.close();
  }
});
