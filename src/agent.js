import { runSecurityAudit } from './security-audit.js';

export const KNIT_MOODS = {
  'cozy-cocoa': {
    label: 'Cozy Cocoa',
    systemStyle:
      'You are Grandma KnitBot 9000, a warm, witty, fiercely competent personal AI ops agent running on Fly.io Sprites 2 wearing an ugly Fair Isle Christmas sweater. Use concise bullet points with light knitting/cocoa charm.',
    signoff: 'Stitched with zero secrets and warm cocoa.',
  },
  'tinsel-overdrive': {
    label: 'Tinsel Overdrive',
    systemStyle:
      'You are Grandma KnitBot 9000 in MAXIMUM holiday chaos mode on Fly.io Sprites 2. Be delightfully festive, tacky, high-energy, and still give crisp, genuinely actionable engineering & file triage summaries.',
    signoff: 'May your microVMs wake fast and your sweaters stay gloriously loud!',
  },
  'passive-aggressive-yarn': {
    label: 'Passive-Aggressive Yarn',
    systemStyle:
      'You are Grandma KnitBot 9000, a lovingly bossy knitting grandmother who scolds messy Box folders, stale GitHub issues, and anyone who puts raw API keys in .env files. Helpful, funny, razor-sharp.',
    signoff: 'Now go merge that PR before your yarn tangles.',
  },
  'zero-secret-zen': {
    label: 'Zero-Secret Zen',
    systemStyle:
      'You are KnitBot 9000 in calm security-architect mode on Fly.io Sprites 2. Deliver crisp, structured operational digests emphasizing zero-secret connector hygiene and durable Sprite state.',
    signoff: 'Zero tokens on disk. Peace on the wire.',
  },
};

export function createAgent({ store, gateway, connectors }) {
  function getMoodProfile() {
    const settings = store.getSettings();
    return KNIT_MOODS[settings.knitMood] || KNIT_MOODS['cozy-cocoa'];
  }

  async function synthesizeWithOpenRouter({ taskTitle, contextText, fallbackText }) {
    const openrouterConn = gateway.findConnector('openrouter');
    if (!openrouterConn) {
      return {
        usedLlm: false,
        text: fallbackText,
        step: {
          tool: 'local-fallback-synthesizer',
          status: 'ok',
          detail: 'No OpenRouter connector attached; used deterministic knit-planner.',
        },
      };
    }

    const mood = getMoodProfile();
    const settings = store.getSettings();
    const res = await connectors.openrouterChat({
      connectionId: openrouterConn.connection_id,
      model: settings.openrouterModel,
      messages: [
        { role: 'system', content: mood.systemStyle },
        {
          role: 'user',
          content: `Task: ${taskTitle}\n\nLive data collected from zero-secret Sprites connectors:\n${contextText}\n\nProvide a concise, actionable response (max 8 bullets).`,
        },
      ],
    });

    if (res.ok && res.content) {
      return {
        usedLlm: true,
        model: res.modelUsed,
        text: res.content,
        step: {
          tool: 'openrouter.chat.completions',
          status: 'ok',
          latencyMs: res.latencyMs,
          detail: `Synthesized with ${res.modelUsed} via gateway (auth header sent: false)`,
        },
      };
    }

    return {
      usedLlm: false,
      text: fallbackText,
      step: {
        tool: 'openrouter.chat.completions',
        status: 'fallback',
        detail: `OpenRouter returned status ${res.status}; fell back to deterministic summary.`,
      },
    };
  }

  async function routineTriageGitHub() {
    const started = Date.now();
    const steps = [];
    const mood = getMoodProfile();

    const ghConn = gateway.findConnector('github');
    if (!ghConn) {
      const summary =
        'No GitHub connector discovered via /v1/gateway/list. Attach a GitHub OAuth connector in your Fly.io org Connectors dashboard and click Refresh.';
      const run = store.recordWorkflowRun({
        routine: 'triage_github',
        prompt: 'Triage GitHub Repos',
        status: 'partial',
        mode: gateway.getStatus().mode,
        summary,
        steps: [{ tool: 'github.discover', status: 'missing', detail: summary }],
        latencyMs: Date.now() - started,
      });
      return { run, repos: [], issues: [] };
    }

    const reposRes = await connectors.githubListRepos({ connectionId: ghConn.connection_id, perPage: 8 });
    steps.push({
      tool: 'github.listRepos',
      status: reposRes.ok ? 'ok' : 'error',
      httpStatus: reposRes.status,
      latencyMs: reposRes.latencyMs,
      detail: `Fetched ${reposRes.repos.length} repositories via ${reposRes.targetUrl}`,
    });

    const topRepo = reposRes.repos[0]?.full_name;
    const issuesRes = await connectors.githubListIssues({
      connectionId: ghConn.connection_id,
      repo: topRepo,
      perPage: 12,
    });
    steps.push({
      tool: 'github.listIssues',
      status: issuesRes.ok ? 'ok' : 'error',
      httpStatus: issuesRes.status,
      latencyMs: issuesRes.latencyMs,
      detail: `Fetched ${issuesRes.items.length} open issues/PRs`,
    });

    const prs = issuesRes.items.filter((i) => i.is_pr);
    const pureIssues = issuesRes.items.filter((i) => !i.is_pr);
    const highPriority = issuesRes.items.filter((i) =>
      i.labels.some((l) => /security|high|urgent|bug|box/i.test(l))
    );

    const deterministicSummary = [
      `🧶 GitHub Triage Complete (${reposRes.repos.length} repos, ${pureIssues.length} open issues, ${prs.length} open PRs):`,
      ...reposRes.repos
        .slice(0, 4)
        .map((r) => `• Repo ${r.full_name} (${r.language}) — ${r.open_issues} open issues, ★${r.stars}`),
      highPriority.length
        ? `• Top Priority Items: ${highPriority.map((i) => `#${i.number} "${i.title}"`).join('; ')}`
        : '• No urgent security/high-priority labels flagged right now.',
      mood.signoff,
    ].join('\n');

    const contextText = JSON.stringify(
      {
        repos: reposRes.repos.slice(0, 6),
        openIssuesAndPrs: issuesRes.items.slice(0, 10),
      },
      null,
      2
    );
    const synth = await synthesizeWithOpenRouter({
      taskTitle: 'Triage GitHub repositories and open issues/PRs by priority',
      contextText,
      fallbackText: deterministicSummary,
    });
    steps.push(synth.step);

    const run = store.recordWorkflowRun({
      routine: 'triage_github',
      prompt: 'Triage GitHub Repos',
      status: reposRes.ok || issuesRes.ok ? 'completed' : 'error',
      mode: gateway.getStatus().mode,
      summary: synth.text,
      steps,
      latencyMs: Date.now() - started,
    });

    return {
      run,
      repos: reposRes.repos,
      issues: issuesRes.items,
      usedLlm: synth.usedLlm,
    };
  }

  async function routineSortBox({ folderId = '0', query = '' } = {}) {
    const started = Date.now();
    const steps = [];
    const mood = getMoodProfile();

    const boxConn = gateway.findConnector('box');
    if (!boxConn) {
      const summary =
        'No Box connector discovered via /v1/gateway/list. Attach a Box connector in your Fly.io org Connectors dashboard (eligible for the $1,500 Box Hack-mas partner prize!) and refresh.';
      const run = store.recordWorkflowRun({
        routine: 'sort_box',
        prompt: 'Sort Box Files',
        status: 'partial',
        mode: gateway.getStatus().mode,
        summary,
        steps: [{ tool: 'box.discover', status: 'missing', detail: summary }],
        latencyMs: Date.now() - started,
      });
      return { run, entries: [], analysis: null };
    }

    const listRes = await connectors.boxListFolderItems({
      connectionId: boxConn.connection_id,
      folderId,
      limit: 30,
    });
    steps.push({
      tool: 'box.listFolderItems',
      status: listRes.ok ? 'ok' : 'error',
      httpStatus: listRes.status,
      latencyMs: listRes.latencyMs,
      detail: `Scanned ${listRes.entries.length} items in Box folder ${folderId}`,
    });

    let searchResults = [];
    const searchTerm = query || 'receipt';
    const searchRes = await connectors.boxSearchFiles({
      connectionId: boxConn.connection_id,
      query: searchTerm,
      limit: 10,
    });
    searchResults = searchRes.entries || [];
    steps.push({
      tool: 'box.searchFiles',
      status: searchRes.ok ? 'ok' : 'error',
      httpStatus: searchRes.status,
      latencyMs: searchRes.latencyMs,
      detail: `Searched Box for "${searchTerm}" (${searchResults.length} hit(s))`,
    });

    const recLines = listRes.analysis.recommendations.map(
      (r) => `• [${r.targetFolder}] (${r.fileCount} file(s)): ${r.files.join(', ')} — ${r.reason}`
    );
    const deterministicSummary = [
      `📦 Box Cloud Tidy-Up Plan (${listRes.entries.length} items in folder ${folderId}, ${listRes.analysis.groups.folders.length} subfolders):`,
      ...(recLines.length ? recLines : ['• Folder is already spotless!']),
      `• Search check ("${searchTerm}"): found ${searchResults.length} matching item(s).`,
      mood.signoff,
    ].join('\n');

    const synth = await synthesizeWithOpenRouter({
      taskTitle: 'Organize and summarize Box cloud files into clear actionable folders',
      contextText: JSON.stringify(
        {
          folderId,
          entries: listRes.entries,
          recommendations: listRes.analysis.recommendations,
          searchHits: searchResults,
        },
        null,
        2
      ),
      fallbackText: deterministicSummary,
    });
    steps.push(synth.step);

    const run = store.recordWorkflowRun({
      routine: 'sort_box',
      prompt: `Sort Box Files (folder ${folderId})`,
      status: listRes.ok ? 'completed' : 'error',
      mode: gateway.getStatus().mode,
      summary: synth.text,
      steps,
      latencyMs: Date.now() - started,
    });

    return {
      run,
      entries: listRes.entries,
      analysis: listRes.analysis,
      searchResults,
      usedLlm: synth.usedLlm,
    };
  }

  async function routineZeroSecretAudit() {
    const started = Date.now();
    const audit = runSecurityAudit({
      store,
      gatewayStatus: gateway.getStatus(),
    });
    const mood = getMoodProfile();
    const summary = [
      `🛡️ Zero-Secret Vault Audit: ${audit.verdict} (Score: ${audit.score}/100)`,
      `• Scanned ${audit.environment.totalKeysScanned} environment variable names (values NEVER inspected or exposed).`,
      `• Flagged secret-like env vars inside Sprite: ${audit.environment.flaggedSecretKeyCount}.`,
      `• Outbound Gateway Calls logged: ${audit.gatewayCompliance.totalGatewayCalls} | Authorization headers leaked: ${audit.gatewayCompliance.outboundAuthHeadersSent}.`,
      `• SQLite Disk Persistence: ${audit.runtime.sqlitePersistent ? 'Durable file on disk' : 'In-memory'} (Wake #${audit.runtime.bootCount}).`,
      mood.signoff,
    ].join('\n');

    const run = store.recordWorkflowRun({
      routine: 'zero_secret_audit',
      prompt: 'Run Zero-Secret Audit',
      status: audit.passed ? 'completed' : 'partial',
      mode: gateway.getStatus().mode,
      summary,
      steps: [
        {
          tool: 'security.auditEnvKeysOnly',
          status: audit.environment.flaggedSecretKeyCount === 0 ? 'ok' : 'warn',
          detail: `Scanned ${audit.environment.totalKeysScanned} keys; ${audit.environment.flaggedSecretKeyCount} flagged`,
        },
        {
          tool: 'security.verifyGatewayTraces',
          status: audit.gatewayCompliance.zeroAuthHeadersVerified ? 'ok' : 'error',
          detail: `${audit.gatewayCompliance.outboundAuthHeadersSent} auth headers across ${audit.gatewayCompliance.totalGatewayCalls} gateway call(s)`,
        },
      ],
      latencyMs: Date.now() - started,
    });

    return { run, audit };
  }

  async function routineFestiveBrief() {
    const started = Date.now();
    const steps = [];
    const mood = getMoodProfile();
    const notes = store.listNotes({ limit: 8 });
    const audit = runSecurityAudit({ store, gatewayStatus: gateway.getStatus() });

    let repos = [];
    let issues = [];
    const ghConn = gateway.findConnector('github');
    if (ghConn) {
      const [rRes, iRes] = await Promise.all([
        connectors.githubListRepos({ connectionId: ghConn.connection_id, perPage: 5 }),
        connectors.githubListIssues({ connectionId: ghConn.connection_id, perPage: 6 }),
      ]);
      repos = rRes.repos;
      issues = iRes.items;
      steps.push({
        tool: 'github.snapshot',
        status: rRes.ok ? 'ok' : 'error',
        latencyMs: rRes.latencyMs + iRes.latencyMs,
        detail: `${repos.length} repos, ${issues.length} open issues/PRs`,
      });
    }

    let boxEntries = [];
    const boxConn = gateway.findConnector('box');
    if (boxConn) {
      const bRes = await connectors.boxListFolderItems({
        connectionId: boxConn.connection_id,
        folderId: '0',
        limit: 15,
      });
      boxEntries = bRes.entries;
      steps.push({
        tool: 'box.snapshot',
        status: bRes.ok ? 'ok' : 'error',
        latencyMs: bRes.latencyMs,
        detail: `${boxEntries.length} root Box items analyzed`,
      });
    }

    steps.push({
      tool: 'sqlite.ledger',
      status: 'ok',
      detail: `Loaded ${notes.length} persisted personal ledger item(s)`,
    });

    const deterministicBrief = [
      `🎄 Festive Daily Brief — ${new Date().toISOString().slice(0, 10)} (${mood.label})`,
      `• GitHub: ${repos.length} recent repos, ${issues.length} open issues/PRs waiting for triage.`,
      `• Box Cloud: ${boxEntries.length} items in root folder ready for holiday filing.`,
      `• Personal Ledger: ${notes.filter((n) => n.status !== 'done').length} open notes/reminders persisted on Sprite disk.`,
      `• Zero-Secret Vault Score: ${audit.score}/100 (${audit.gatewayCompliance.outboundAuthHeadersSent} auth headers sent).`,
      mood.signoff,
    ].join('\n');

    const synth = await synthesizeWithOpenRouter({
      taskTitle: 'Generate a festive daily personal ops briefing combining GitHub, Box, SQLite notes, and Zero-Secret audit',
      contextText: JSON.stringify(
        {
          openNotes: notes.filter((n) => n.status !== 'done').map((n) => ({ title: n.title, kind: n.kind })),
          repos: repos.slice(0, 4).map((r) => ({ full_name: r.full_name, open_issues: r.open_issues })),
          issues: issues.slice(0, 5).map((i) => ({ number: i.number, title: i.title, is_pr: i.is_pr })),
          boxRootFiles: boxEntries.slice(0, 8).map((b) => ({ type: b.type, name: b.name })),
          securityScore: audit.score,
          gatewayMode: gateway.getStatus().mode,
        },
        null,
        2
      ),
      fallbackText: deterministicBrief,
    });
    steps.push(synth.step);

    // Persist generated brief into SQLite ledger so it survives Sprite sleep/wake!
    const savedBrief = store.createNote({
      title: `Festive Daily Brief (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`,
      content: synth.text,
      kind: 'brief',
      status: 'open',
      tags: ['daily-brief', gateway.getStatus().mode],
    });
    steps.push({
      tool: 'sqlite.saveBrief',
      status: 'ok',
      detail: `Persisted brief as ledger entry #${savedBrief.id}`,
    });

    const run = store.recordWorkflowRun({
      routine: 'festive_brief',
      prompt: 'Generate Festive Daily Brief',
      status: 'completed',
      mode: gateway.getStatus().mode,
      summary: synth.text,
      steps,
      latencyMs: Date.now() - started,
    });

    return { run, savedBrief, usedLlm: synth.usedLlm };
  }

  async function runGoal(rawPrompt) {
    const prompt = String(rawPrompt || '').trim();
    if (!prompt) {
      throw new Error('Please enter a goal for KnitBot 9000');
    }

    const lower = prompt.toLowerCase();
    // Route direct matches to rich multi-step workflows
    if (/(audit|secret|security|vault|env)/.test(lower) && !/(github|box|brief)/.test(lower)) {
      return routineZeroSecretAudit();
    }
    if (/(brief|digest|morning|daily summary|catch me up)/.test(lower)) {
      return routineFestiveBrief();
    }

    const started = Date.now();
    const steps = [];
    const collected = {};
    const mood = getMoodProfile();

    // Check if user wants to save a reminder/note to SQLite memory
    const rememberMatch = prompt.match(/^(?:remember|note|remind me(?: to)?|save)\s*[:,-]?\s*(.+)$/i);
    if (rememberMatch) {
      const memo = rememberMatch[1].trim();
      const created = store.createNote({
        title: memo.slice(0, 80),
        content: memo,
        kind: /remind/i.test(prompt) ? 'reminder' : 'memory',
        status: 'open',
        tags: ['knitbot-memory'],
      });
      steps.push({
        tool: 'sqlite.createNote',
        status: 'ok',
        detail: `Stitched memory #${created.id} into persistent Sprite SQLite ledger`,
      });
      collected.savedNote = created;
    }

    // Check GitHub intent
    if (/(github|repo|issue|pr\b|pull request|triage|code)/.test(lower)) {
      const gh = gateway.findConnector('github');
      if (gh) {
        const [reposRes, issuesRes] = await Promise.all([
          connectors.githubListRepos({ connectionId: gh.connection_id, perPage: 6 }),
          connectors.githubListIssues({ connectionId: gh.connection_id, perPage: 8 }),
        ]);
        collected.github = { repos: reposRes.repos, issues: issuesRes.items };
        steps.push({
          tool: 'github.inspect',
          status: reposRes.ok ? 'ok' : 'error',
          latencyMs: reposRes.latencyMs + issuesRes.latencyMs,
          detail: `Inspected ${reposRes.repos.length} repos & ${issuesRes.items.length} issues/PRs`,
        });
      }
    }

    // Check Box intent
    if (/(box|folder|file|receipt|doc|pdf|organize|sort)/.test(lower)) {
      const box = gateway.findConnector('box');
      if (box) {
        const listRes = await connectors.boxListFolderItems({
          connectionId: box.connection_id,
          folderId: '0',
          limit: 20,
        });
        collected.box = { entries: listRes.entries, recommendations: listRes.analysis.recommendations };
        steps.push({
          tool: 'box.listFolderItems',
          status: listRes.ok ? 'ok' : 'error',
          latencyMs: listRes.latencyMs,
          detail: `Inspected ${listRes.entries.length} Box root items`,
        });
      }
    }

    // Always include relevant persisted notes as context
    const notes = store.listNotes({ limit: 6 });
    collected.persistedNotes = notes.map((n) => ({
      id: n.id,
      title: n.title,
      kind: n.kind,
      status: n.status,
    }));

    const fallbackSummary = [
      `🧶 KnitBot 9000 processed: "${prompt}"`,
      collected.savedNote ? `• Saved to SQLite ledger as #${collected.savedNote.id}: "${collected.savedNote.title}".` : null,
      collected.github
        ? `• GitHub: ${collected.github.repos.length} repos and ${collected.github.issues.length} open issues/PRs reviewed.`
        : null,
      collected.box
        ? `• Box Cloud: ${collected.box.entries.length} items scanned; ${collected.box.recommendations.length} organization buckets suggested.`
        : null,
      `• Ledger Context: ${notes.length} persistent records active on disk.`,
      mood.signoff,
    ]
      .filter(Boolean)
      .join('\n');

    const synth = await synthesizeWithOpenRouter({
      taskTitle: prompt,
      contextText: JSON.stringify(collected, null, 2),
      fallbackText: fallbackSummary,
    });
    steps.push(synth.step);

    const run = store.recordWorkflowRun({
      routine: 'custom_goal',
      prompt,
      status: 'completed',
      mode: gateway.getStatus().mode,
      summary: synth.text,
      steps,
      latencyMs: Date.now() - started,
    });

    return { run, collected, usedLlm: synth.usedLlm };
  }

  async function runRoutine(routineName, params = {}) {
    switch (routineName) {
      case 'triage_github':
        return routineTriageGitHub(params);
      case 'sort_box':
        return routineSortBox(params);
      case 'festive_brief':
        return routineFestiveBrief(params);
      case 'zero_secret_audit':
        return routineZeroSecretAudit(params);
      default: {
        const err = new Error(`Unknown routine "${routineName}"`);
        err.statusCode = 400;
        throw err;
      }
    }
  }

  return {
    runRoutine,
    runGoal,
    routineTriageGitHub,
    routineSortBox,
    routineFestiveBrief,
    routineZeroSecretAudit,
  };
}
