// Honest Local Sandbox Simulator for running SweaterOps off-Sprite.
// Never pretends to be a live Fly.io Sprite gateway; every call is clearly badged `mode: "simulator"`.

export function createSimulator() {
  const repos = [
    {
      id: 9001,
      name: 'sweaterops-knitbot-9000',
      full_name: 'hackmas-maker/sweaterops-knitbot-9000',
      private: false,
      description: 'Gloriously tacky zero-secret personal agent for Fly.io Sprites 2',
      language: 'JavaScript',
      stargazers_count: 42,
      open_issues_count: 3,
      updated_at: '2026-12-26T06:15:00Z',
      html_url: 'https://github.com/hackmas-maker/sweaterops-knitbot-9000',
    },
    {
      id: 9002,
      name: 'sprites-holiday-pipelines',
      full_name: 'hackmas-maker/sprites-holiday-pipelines',
      private: true,
      description: 'Durable microVM automations for personal docs and triage',
      language: 'TypeScript',
      stargazers_count: 19,
      open_issues_count: 2,
      updated_at: '2026-12-25T21:40:00Z',
      html_url: 'https://github.com/hackmas-maker/sprites-holiday-pipelines',
    },
    {
      id: 9003,
      name: 'grandmas-fair-isle-svg',
      full_name: 'hackmas-maker/grandmas-fair-isle-svg',
      private: false,
      description: 'Procedural Fair Isle knitting patterns in pure SVG',
      language: 'CSS',
      stargazers_count: 88,
      open_issues_count: 1,
      updated_at: '2026-12-24T18:10:00Z',
      html_url: 'https://github.com/hackmas-maker/grandmas-fair-isle-svg',
    },
  ];

  let nextIssueNumber = 104;
  const issues = [
    {
      id: 50101,
      number: 101,
      title: 'Add Box connector folder organizer for receipts & holiday specs',
      state: 'open',
      labels: [{ name: 'enhancement' }, { name: 'box-prize' }],
      user: { login: 'hackmas-maker' },
      repository: { full_name: 'hackmas-maker/sweaterops-knitbot-9000' },
      created_at: '2026-12-26T01:10:00Z',
      html_url: 'https://github.com/hackmas-maker/sweaterops-knitbot-9000/issues/101',
    },
    {
      id: 50102,
      number: 102,
      title: 'Verify zero raw API keys inside Sprite env during audit',
      state: 'open',
      labels: [{ name: 'security' }, { name: 'priority:high' }],
      user: { login: 'hackmas-maker' },
      repository: { full_name: 'hackmas-maker/sweaterops-knitbot-9000' },
      created_at: '2026-12-26T03:45:00Z',
      html_url: 'https://github.com/hackmas-maker/sweaterops-knitbot-9000/issues/102',
    },
    {
      id: 50103,
      number: 103,
      title: 'PR: Add Maximum Sequin Chaos mode to Tackiness Dial',
      state: 'open',
      pull_request: { url: 'https://api.github.com/repos/hackmas-maker/sweaterops-knitbot-9000/pulls/103' },
      labels: [{ name: 'ugliest-sweater' }],
      user: { login: 'grandma-knitbot' },
      repository: { full_name: 'hackmas-maker/sweaterops-knitbot-9000' },
      created_at: '2026-12-26T05:20:00Z',
      html_url: 'https://github.com/hackmas-maker/sweaterops-knitbot-9000/pull/103',
    },
  ];

  let nextBoxId = 20010;
  const boxFolders = {
    '0': [
      {
        type: 'folder',
        id: '10001',
        name: 'Hack-mas 2026 Submission',
        size: 0,
        modified_at: '2026-12-26T04:00:00Z',
        parent: { id: '0', name: 'All Files' },
      },
      {
        type: 'folder',
        id: '10002',
        name: '2026 Tax & Gift Receipts',
        size: 0,
        modified_at: '2026-12-22T15:30:00Z',
        parent: { id: '0', name: 'All Files' },
      },
      {
        type: 'file',
        id: '20001',
        name: 'Q4-Infra-Budget-Notes.pdf',
        size: 284120,
        modified_at: '2026-12-25T19:15:00Z',
        parent: { id: '0', name: 'All Files' },
      },
      {
        type: 'file',
        id: '20002',
        name: 'SweaterOps-Architecture-Draft.md',
        size: 14820,
        modified_at: '2026-12-26T05:10:00Z',
        parent: { id: '0', name: 'All Files' },
      },
      {
        type: 'file',
        id: '20003',
        name: 'Reindeer-FairIsle-Chart.png',
        size: 612400,
        modified_at: '2026-12-24T12:00:00Z',
        parent: { id: '0', name: 'All Files' },
      },
      {
        type: 'file',
        id: '20004',
        name: 'Holiday-Flight-Confirmation-2026.pdf',
        size: 192300,
        modified_at: '2026-12-20T09:45:00Z',
        parent: { id: '0', name: 'All Files' },
      },
      {
        type: 'file',
        id: '20005',
        name: 'Eggnog-Procurement-Receipt.csv',
        size: 4290,
        modified_at: '2026-12-23T17:20:00Z',
        parent: { id: '0', name: 'All Files' },
      },
    ],
    '10001': [
      {
        type: 'file',
        id: '20006',
        name: 'Hackmas-Demo-Script.md',
        size: 9120,
        modified_at: '2026-12-26T05:50:00Z',
        parent: { id: '10001', name: 'Hack-mas 2026 Submission' },
      },
      {
        type: 'file',
        id: '20007',
        name: 'Fly-Sprites-Connector-Checklist.txt',
        size: 3180,
        modified_at: '2026-12-26T06:05:00Z',
        parent: { id: '10001', name: 'Hack-mas 2026 Submission' },
      },
    ],
    '10002': [
      {
        type: 'file',
        id: '20008',
        name: 'Yarn-Wholesale-Invoice-Dec2026.pdf',
        size: 128400,
        modified_at: '2026-12-21T11:20:00Z',
        parent: { id: '10002', name: '2026 Tax & Gift Receipts' },
      },
    ],
  };

  function getListResponse() {
    return {
      simulated: true,
      gateway: 'simulator://local-sandbox/v1/gateway',
      connected: [
        {
          provider: 'github',
          connection_id: 'conn_sim_github_01',
          name: 'GitHub (Sandbox Simulator)',
          gateway_base_url: 'simulator://local-sandbox/v1/gateway/github/conn_sim_github_01',
          scopes: ['repo', 'read:user'],
          managed: false,
          status: 'simulated',
          usage_snippet:
            'curl http://sprite.internal/v1/gateway/github/conn_sim_github_01/user/repos',
        },
        {
          provider: 'box',
          connection_id: 'conn_sim_box_01',
          name: 'Box Content Cloud (Sandbox Simulator)',
          gateway_base_url: 'simulator://local-sandbox/v1/gateway/box/conn_sim_box_01',
          scopes: ['root_readwrite'],
          managed: false,
          status: 'simulated',
          usage_snippet:
            'curl http://sprite.internal/v1/gateway/box/conn_sim_box_01/folders/0/items',
        },
        {
          provider: 'openrouter',
          connection_id: 'conn_sim_openrouter_managed',
          name: 'OpenRouter (Managed Sandbox Simulator)',
          gateway_base_url:
            'simulator://local-sandbox/v1/gateway/openrouter/conn_sim_openrouter_managed',
          scopes: ['chat:completions'],
          managed: true,
          status: 'simulated',
          usage_snippet:
            'curl -X POST http://sprite.internal/v1/gateway/openrouter/conn_sim_openrouter_managed/chat/completions',
        },
        {
          provider: 'custom_api',
          connection_id: 'conn_sim_northpole_01',
          name: 'northpole-ops (Custom API Simulator)',
          gateway_base_url:
            'simulator://local-sandbox/v1/gateway/custom_api/conn_sim_northpole_01',
          scopes: ['read', 'write'],
          managed: false,
          custom: true,
          status: 'simulated',
          usage_snippet:
            'curl http://sprite.internal/v1/gateway/custom_api/conn_sim_northpole_01/sleigh/telemetry',
        },
      ],
      available: [
        {
          provider: 'slack',
          name: 'Slack',
          setup_url: 'https://fly.io/dashboard',
          description: 'Connect Slack via Fly.io Sprites Connectors dashboard',
        },
        {
          provider: 'linear',
          name: 'Linear',
          setup_url: 'https://fly.io/dashboard',
          description: 'Connect Linear issue tracking with deny-by-default path policies',
        },
      ],
    };
  }

  function handleRequest({ provider, connectionId, path: reqPath, method = 'GET', body = null }) {
    const cleanMethod = String(method || 'GET').toUpperCase();
    const rawPath = String(reqPath || '').replace(/^\/+/, '');
    const [pathOnly, queryString = ''] = rawPath.split('?');
    const params = new URLSearchParams(queryString);
    const normalizedProvider = String(provider || '').toLowerCase();

    if (normalizedProvider === 'github') {
      if (cleanMethod === 'GET' && pathOnly === 'user/repos') {
        return { status: 200, data: repos };
      }
      if (cleanMethod === 'GET' && pathOnly === 'issues') {
        return { status: 200, data: issues };
      }
      const repoIssuesMatch = pathOnly.match(/^repos\/([^/]+)\/([^/]+)\/issues$/);
      if (repoIssuesMatch) {
        const fullName = `${repoIssuesMatch[1]}/${repoIssuesMatch[2]}`;
        if (cleanMethod === 'GET') {
          const filtered = issues.filter(
            (i) => i.repository?.full_name?.toLowerCase() === fullName.toLowerCase()
          );
          return { status: 200, data: filtered.length ? filtered : issues };
        }
        if (cleanMethod === 'POST') {
          const created = {
            id: 50000 + nextIssueNumber,
            number: nextIssueNumber++,
            title: body?.title || 'Untitled KnitBot Triage Note',
            body: body?.body || '',
            state: 'open',
            labels: (body?.labels || ['knitbot-triage']).map((name) =>
              typeof name === 'string' ? { name } : name
            ),
            user: { login: 'knitbot-9000[sprite]' },
            repository: { full_name: fullName },
            created_at: new Date().toISOString(),
            html_url: `https://github.com/${fullName}/issues/${nextIssueNumber - 1}`,
            simulated: true,
          };
          issues.unshift(created);
          return { status: 201, data: created };
        }
      }
      return {
        status: 200,
        data: {
          simulated: true,
          provider: 'github',
          connection_id: connectionId,
          path: pathOnly,
          message: 'Simulated GitHub endpoint response',
        },
      };
    }

    if (normalizedProvider === 'box') {
      const boxPath = pathOnly.replace(/^2\.0\//, '');
      const folderItemsMatch = boxPath.match(/^folders\/([^/]+)\/items$/);
      if (cleanMethod === 'GET' && folderItemsMatch) {
        const folderId = folderItemsMatch[1];
        const entries = boxFolders[folderId] || [];
        return {
          status: 200,
          data: {
            total_count: entries.length,
            offset: 0,
            limit: 100,
            entries,
            simulated: true,
          },
        };
      }
      if (cleanMethod === 'GET' && boxPath === 'search') {
        const q = (params.get('query') || '').trim().toLowerCase();
        const allEntries = Object.values(boxFolders).flat();
        const matches = q
          ? allEntries.filter((e) => e.name.toLowerCase().includes(q))
          : allEntries;
        return {
          status: 200,
          data: {
            total_count: matches.length,
            limit: 20,
            offset: 0,
            entries: matches,
            simulated: true,
          },
        };
      }
      if (cleanMethod === 'POST' && boxPath === 'folders') {
        const parentId = String(body?.parent?.id || '0');
        const newFolder = {
          type: 'folder',
          id: String(nextBoxId++),
          name: String(body?.name || 'KnitBot Sorted Folder').slice(0, 120),
          size: 0,
          modified_at: new Date().toISOString(),
          parent: { id: parentId, name: parentId === '0' ? 'All Files' : `Folder ${parentId}` },
          simulated: true,
        };
        if (!boxFolders[parentId]) boxFolders[parentId] = [];
        boxFolders[parentId].unshift(newFolder);
        boxFolders[newFolder.id] = [];
        return { status: 201, data: newFolder };
      }
      return {
        status: 200,
        data: {
          simulated: true,
          provider: 'box',
          connection_id: connectionId,
          path: boxPath,
          entries: boxFolders['0'],
        },
      };
    }

    if (normalizedProvider === 'openrouter') {
      const userMsg =
        body?.messages?.findLast?.((m) => m.role === 'user')?.content ||
        'Generate a festive personal status brief.';
      const model = body?.model || 'openai/gpt-4o-mini';
      const reply = buildSimulatedLlmReply(userMsg);
      return {
        status: 200,
        data: {
          id: `chatcmpl-sim-${Date.now()}`,
          model: `${model} (local-simulator)`,
          simulated: true,
          choices: [
            {
              index: 0,
              finish_reason: 'stop',
              message: {
                role: 'assistant',
                content: reply,
              },
            },
          ],
          usage: {
            prompt_tokens: Math.ceil(userMsg.length / 4),
            completion_tokens: Math.ceil(reply.length / 4),
            total_tokens: Math.ceil((userMsg.length + reply.length) / 4),
          },
        },
      };
    }

    // Generic custom API simulator
    return {
      status: 200,
      data: {
        simulated: true,
        provider: normalizedProvider,
        connection_id: connectionId,
        method: cleanMethod,
        path: pathOnly || '/',
        query: Object.fromEntries(params.entries()),
        echo_body: body,
        telemetry: {
          cocoa_temp_celsius: 68.4,
          yarn_tension: 'optimal',
          sleigh_status: 'parked-on-fly-edge',
          secrets_inside_sprite: 0,
        },
        timestamp: new Date().toISOString(),
      },
    };
  }

  return {
    getListResponse,
    handleRequest,
  };
}

function buildSimulatedLlmReply(promptText) {
  const lower = String(promptText || '').toLowerCase();
  if (lower.includes('box') && (lower.includes('organ') || lower.includes('sort'))) {
    return [
      '🧶 KnitBot 9000 Box Organization Plan (Sandbox Simulator):',
      '1. Finance & Receipts → Move Eggnog-Procurement-Receipt.csv and Q4-Infra-Budget-Notes.pdf into "2026 Tax & Gift Receipts".',
      '2. Hack-mas Project Hub → Keep SweaterOps-Architecture-Draft.md alongside Hackmas-Demo-Script.md inside "Hack-mas 2026 Submission".',
      '3. Travel & Media → Create "Holiday Travel & Assets" for Holiday-Flight-Confirmation-2026.pdf and Reindeer-FairIsle-Chart.png.',
      'Security note: Every Box API call ran without any Box OAuth token stored inside the Sprite.',
    ].join('\n');
  }
  if (lower.includes('brief') || lower.includes('digest')) {
    return [
      '🎄 Grandma KnitBot 9000 — Festive Daily Brief (Sandbox Simulator)',
      '• GitHub Pulse: 3 repositories tracked; prioritize security issue #102 ("Verify zero raw API keys inside Sprite env") and review PR #103 ("Maximum Sequin Chaos").',
      '• Box Cloud Pulse: 7 root entries ready for tidy holiday filing — 2 PDFs, 1 Markdown spec, 1 CSV receipt, 1 PNG knit chart, and 2 folders.',
      '• Sprite Vault Status: Zero third-party credentials in process.env; all outbound connector hops use zero-auth Sprites Gateway routing.',
      '• Recommended Next Stitch: Attach your live GitHub, Box, and Managed OpenRouter connectors on Fly.io Sprites 2 and refresh discovery!',
    ].join('\n');
  }
  return [
    '🧶 KnitBot 9000 Plan (Sandbox Simulator):',
    `Goal received: "${String(promptText).slice(0, 180)}"`,
    '• Checked discovered connectors through the zero-secret Sprites Gateway interface.',
    '• Executed matching GitHub/Box/Vault checks without touching any local secret tokens.',
    '• Stitched the outcome into your persistent SQLite ledger so it survives Sprite sleep/wake cycles.',
  ].join('\n');
}
