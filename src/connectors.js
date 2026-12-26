// High-level provider connector handlers routed strictly through Fly.io Sprites Gateway.
// Zero provider credentials are ever attached by this code.

const GITHUB_HEADERS = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'SweaterOps-KnitBot-9000/1.0',
  'X-GitHub-Api-Version': '2022-11-28',
};

function sanitizeRepoSlug(repo) {
  const clean = String(repo || '').trim();
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(clean)) {
    throw new Error('Repository must be in "owner/repo" format');
  }
  return clean;
}

function sanitizeBoxId(id) {
  const clean = String(id ?? '0').trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) {
    throw new Error('Invalid Box folder ID');
  }
  return clean;
}

export function categorizeBoxEntries(entries = []) {
  const groups = {
    folders: [],
    financeAndReceipts: [],
    docsAndSpecs: [],
    mediaAndDesign: [],
    otherFiles: [],
  };

  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'folder') {
      groups.folders.push(item);
      continue;
    }
    const name = String(item.name || '').toLowerCase();
    if (/(receipt|invoice|tax|budget|expense|payroll|billing|\.csv|\.xlsx?)$/.test(name) || /(receipt|invoice|tax|budget)/.test(name)) {
      groups.financeAndReceipts.push(item);
    } else if (/(\.md|\.txt|\.docx?|\.pdf|spec|draft|notes|checklist|confirmation)/.test(name)) {
      groups.docsAndSpecs.push(item);
    } else if (/(\.png|\.jpe?g|\.svg|\.gif|\.webp|\.mp4|\.mov|\.fig|chart|design)/.test(name)) {
      groups.mediaAndDesign.push(item);
    } else {
      groups.otherFiles.push(item);
    }
  }

  const recommendations = [];
  if (groups.financeAndReceipts.length > 0) {
    recommendations.push({
      targetFolder: 'Finance & Holiday Receipts',
      fileCount: groups.financeAndReceipts.length,
      files: groups.financeAndReceipts.map((f) => f.name),
      reason: 'Consolidate financial PDFs, CSVs, budgets, and invoices for year-end review.',
    });
  }
  if (groups.docsAndSpecs.length > 0) {
    recommendations.push({
      targetFolder: 'Active Docs & Specs',
      fileCount: groups.docsAndSpecs.length,
      files: groups.docsAndSpecs.map((f) => f.name),
      reason: 'Keep project drafts, architecture docs, and travel confirmations easy to find.',
    });
  }
  if (groups.mediaAndDesign.length > 0) {
    recommendations.push({
      targetFolder: 'Creative & Fair Isle Assets',
      fileCount: groups.mediaAndDesign.length,
      files: groups.mediaAndDesign.map((f) => f.name),
      reason: 'Group charts, images, and design assets separately from text docs.',
    });
  }
  if (groups.otherFiles.length > 0) {
    recommendations.push({
      targetFolder: 'Misc Archive',
      fileCount: groups.otherFiles.length,
      files: groups.otherFiles.map((f) => f.name),
      reason: 'Tidy remaining loose files out of the root folder.',
    });
  }

  return { groups, recommendations };
}

export function createConnectorHandlers({ gateway }) {
  // ---- GitHub Connector ----
  async function githubListRepos({ connectionId, perPage = 10 } = {}) {
    const limit = Math.min(30, Math.max(1, Number(perPage) || 10));
    const res = await gateway.callConnector({
      provider: 'github',
      connectionId,
      method: 'GET',
      path: `user/repos?sort=updated&per_page=${limit}`,
      headers: GITHUB_HEADERS,
      summary: `GitHub: list top ${limit} updated repositories`,
    });
    const repos = Array.isArray(res.data)
      ? res.data.map((r) => ({
          id: r.id,
          name: r.name,
          full_name: r.full_name,
          private: Boolean(r.private),
          description: r.description || '',
          language: r.language || 'Unknown',
          stars: r.stargazers_count ?? 0,
          open_issues: r.open_issues_count ?? 0,
          updated_at: r.updated_at || null,
          html_url: r.html_url || null,
        }))
      : [];
    return { ...res, repos };
  }

  async function githubListIssues({ connectionId, repo, perPage = 15 } = {}) {
    const limit = Math.min(30, Math.max(1, Number(perPage) || 15));
    const path = repo
      ? `repos/${sanitizeRepoSlug(repo)}/issues?state=open&per_page=${limit}`
      : `issues?filter=all&state=open&per_page=${limit}`;
    const res = await gateway.callConnector({
      provider: 'github',
      connectionId,
      method: 'GET',
      path,
      headers: GITHUB_HEADERS,
      summary: repo ? `GitHub: list open issues/PRs in ${repo}` : 'GitHub: list open issues & PRs',
    });
    const items = Array.isArray(res.data)
      ? res.data.map((i) => ({
          id: i.id,
          number: i.number,
          title: i.title,
          state: i.state,
          is_pr: Boolean(i.pull_request),
          repo: i.repository?.full_name || repo || 'unknown',
          author: i.user?.login || 'unknown',
          labels: Array.isArray(i.labels)
            ? i.labels.map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean)
            : [],
          created_at: i.created_at || null,
          html_url: i.html_url || null,
        }))
      : [];
    return { ...res, items };
  }

  async function githubCreateIssue({ connectionId, repo, title, body = '', labels = [] }) {
    const slug = sanitizeRepoSlug(repo);
    const cleanTitle = String(title || '').trim().slice(0, 200);
    if (!cleanTitle) {
      throw new Error('Issue title is required');
    }
    const cleanLabels = Array.isArray(labels)
      ? labels.map((l) => String(l).trim()).filter(Boolean).slice(0, 8)
      : String(labels || '')
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 8);

    const payload = {
      title: cleanTitle,
      body: String(body || 'Opened via SweaterOps (Grandma KnitBot 9000) through Fly.io Sprites Gateway.').slice(
        0,
        4000
      ),
    };
    if (cleanLabels.length > 0) {
      payload.labels = cleanLabels;
    }

    return gateway.callConnector({
      provider: 'github',
      connectionId,
      method: 'POST',
      path: `repos/${slug}/issues`,
      headers: GITHUB_HEADERS,
      body: payload,
      summary: `GitHub: create issue in ${slug} ("${cleanTitle.slice(0, 48)}")`,
    });
  }

  // ---- Box Connector ($1,500 Box Partner Prize!) ----
  async function boxRequestWithVersionFallback({ connectionId, method = 'GET', path, body, summary }) {
    const versionedPath = path.startsWith('2.0/') ? path : `2.0/${path}`;
    const first = await gateway.callConnector({
      provider: 'box',
      connectionId,
      method,
      path: versionedPath,
      body,
      summary,
    });
    // Fallback for custom Box connectors whose base_api_url already ends with /2.0.
    if (!first.ok && (first.status === 404 || first.status === 403) && versionedPath !== path) {
      return gateway.callConnector({
        provider: 'box',
        connectionId,
        method,
        path,
        body,
        summary: `${summary} (unprefixed fallback)`,
      });
    }
    return first;
  }

  async function boxListFolderItems({ connectionId, folderId = '0', limit = 30 } = {}) {
    const safeFolder = sanitizeBoxId(folderId);
    const max = Math.min(100, Math.max(1, Number(limit) || 30));
    const res = await boxRequestWithVersionFallback({
      connectionId,
      method: 'GET',
      path: `folders/${safeFolder}/items?fields=id,name,type,size,modified_at,parent&limit=${max}`,
      summary: `Box: list items in folder ${safeFolder}`,
    });
    const entries = Array.isArray(res.data?.entries) ? res.data.entries : [];
    const analysis = categorizeBoxEntries(entries);
    return { ...res, folderId: safeFolder, entries, analysis };
  }

  async function boxSearchFiles({ connectionId, query, limit = 20 } = {}) {
    const cleanQuery = String(query || '').trim().slice(0, 120);
    if (!cleanQuery) {
      throw new Error('Box search query is required');
    }
    const max = Math.min(50, Math.max(1, Number(limit) || 20));
    const res = await boxRequestWithVersionFallback({
      connectionId,
      method: 'GET',
      path: `search?query=${encodeURIComponent(cleanQuery)}&limit=${max}&fields=id,name,type,size,modified_at,parent`,
      summary: `Box: search "${cleanQuery}"`,
    });
    const entries = Array.isArray(res.data?.entries) ? res.data.entries : [];
    return { ...res, query: cleanQuery, entries };
  }

  async function boxCreateFolder({ connectionId, name, parentId = '0' } = {}) {
    const cleanName = String(name || '').trim().slice(0, 120);
    if (!cleanName) {
      throw new Error('Folder name is required');
    }
    const safeParent = sanitizeBoxId(parentId);
    return boxRequestWithVersionFallback({
      connectionId,
      method: 'POST',
      path: 'folders',
      body: {
        name: cleanName,
        parent: { id: safeParent },
      },
      summary: `Box: create folder "${cleanName}" in parent ${safeParent}`,
    });
  }

  // ---- OpenRouter Connector (Fly's Managed Provider!) ----
  async function openrouterChat({
    connectionId,
    model = 'openai/gpt-4o-mini',
    messages = [],
    temperature = 0.7,
    maxTokens = 650,
  }) {
    const payload = {
      model: String(model || 'openai/gpt-4o-mini'),
      messages,
      temperature,
      max_tokens: maxTokens,
    };

    let res = await gateway.callConnector({
      provider: 'openrouter',
      connectionId,
      method: 'POST',
      path: 'chat/completions',
      headers: {
        'HTTP-Referer': 'https://sweaterops.sprites.app',
        'X-Title': 'SweaterOps KnitBot 9000',
      },
      body: payload,
      summary: `OpenRouter: chat completion (${payload.model})`,
    });

    if (!res.ok && res.status === 404) {
      res = await gateway.callConnector({
        provider: 'openrouter',
        connectionId,
        method: 'POST',
        path: 'v1/chat/completions',
        headers: {
          'HTTP-Referer': 'https://sweaterops.sprites.app',
          'X-Title': 'SweaterOps KnitBot 9000',
        },
        body: payload,
        summary: `OpenRouter: chat completion v1 fallback (${payload.model})`,
      });
    }

    const content =
      res.data?.choices?.[0]?.message?.content ||
      res.data?.choices?.[0]?.text ||
      null;

    return {
      ...res,
      content,
      modelUsed: res.data?.model || payload.model,
      usage: res.data?.usage || null,
    };
  }

  // ---- Generic Custom API Connector ----
  async function callCustomApi({ provider, connectionId, method = 'GET', path, body }) {
    const upper = String(method || 'GET').toUpperCase();
    if (upper !== 'GET' && upper !== 'POST') {
      const err = new Error('Custom API workbench only permits safe GET or POST methods');
      err.statusCode = 400;
      throw err;
    }
    const connector = gateway.findConnector(provider, connectionId);
    if (!connector) {
      const err = new Error(`Connector "${provider || connectionId}" was not found in /list`);
      err.statusCode = 404;
      throw err;
    }
    return gateway.callConnector({
      provider: connector.provider,
      connectionId: connector.connection_id,
      method: upper,
      path,
      body: upper === 'POST' ? body : undefined,
      summary: `Custom API (${connector.name}): ${upper} /${String(path || '').replace(/^\/+/, '')}`,
    });
  }

  return {
    githubListRepos,
    githubListIssues,
    githubCreateIssue,
    boxListFolderItems,
    boxSearchFiles,
    boxCreateFolder,
    openrouterChat,
    callCustomApi,
  };
}
