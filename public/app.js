// SweaterOps (Grandma's KnitBot 9000) — Vanilla ES Module Frontend
// Zero build step, zero innerHTML sinks (strict Trusted Types compatible).

const TACKINESS_LABELS = {
  1: 'Cozy Knit (1/3)',
  2: 'Festive Jingle (2/3)',
  3: 'MAXIMUM SEQUIN CHAOS (3/3)',
};

const MOOD_CAPTIONS = {
  'cozy-cocoa':
    'Stitched with zero secrets inside the Sprite, durable SQLite memory on disk, and warm peppermint cocoa.',
  'tinsel-overdrive':
    'TINSEL OVERDRIVE ENGAGED! Routing zero-token API calls at maximum festive sweater wattage!',
  'passive-aggressive-yarn':
    'Grandma KnitBot sees your messy Box root folder and those unmerged PRs. Let us tidy up—no raw API keys allowed.',
  'zero-secret-zen':
    'Zero tokens in process.env. Every outbound hop authenticated purely by Fly.io Sprite identity.',
};

const state = {
  status: null,
  connectors: [],
  available: [],
  notes: [],
  runs: [],
  traces: [],
  boxFolderId: '0',
  noteFilter: '',
};

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k === 'className') {
      node.className = v;
    } else if (k === 'textContent') {
      node.textContent = String(v);
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) {
        node.dataset[dk] = String(dv);
      }
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function announce(message) {
  const region = document.getElementById('live-status');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 40);
}

async function api(path, options = {}) {
  const init = {
    method: options.method || 'GET',
    headers: { Accept: 'application/json' },
  };
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

// Progressive enhancement fallback for <dialog closedby="any">
function wireDialogFallbacks() {
  const dialogs = document.querySelectorAll('dialog');
  for (const dialog of dialogs) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }
}

// Lightweight falling snow dots (pure DOM + CSS classes, zero inline styles / zero innerHTML)
function buildSnowflakes() {
  const layer = document.getElementById('snow-layer');
  if (!layer) return;
  const glyphs = ['❄', '❅', '•', '✦'];
  const flakes = [];
  for (let i = 0; i < 18; i += 1) {
    flakes.push(
      el('span', {
        className: 'snowflake',
        textContent: glyphs[i % glyphs.length],
      })
    );
  }
  layer.replaceChildren(...flakes);
}

// Apply persisted sweater appearance settings
function applySettingsUI(settings) {
  if (!settings) return;
  const level = Math.min(3, Math.max(1, Number(settings.tackinessLevel) || 2));
  document.body.dataset.tackiness = String(level);
  const dial = document.getElementById('tackiness-dial');
  const dialLabel = document.getElementById('tackiness-label');
  if (dial) dial.value = String(level);
  if (dialLabel) dialLabel.textContent = TACKINESS_LABELS[level] || TACKINESS_LABELS[2];

  const lightsOn = settings.lightsEnabled !== false;
  document.body.dataset.lights = lightsOn ? 'on' : 'off';
  const lightsBtn = document.getElementById('toggle-lights-btn');
  if (lightsBtn) lightsBtn.textContent = lightsOn ? 'Pause Lights' : 'Play Lights';

  const snowOn = settings.snowEnabled !== false;
  document.body.dataset.snow = snowOn ? 'on' : 'off';
  const snowBtn = document.getElementById('toggle-snow-btn');
  if (snowBtn) snowBtn.textContent = snowOn ? 'Pause Snow' : 'Play Snow';

  const moodSelect = document.getElementById('knit-mood-select');
  if (moodSelect && settings.knitMood) {
    moodSelect.value = settings.knitMood;
  }
  const caption = document.getElementById('mascot-caption');
  if (caption) {
    caption.textContent = MOOD_CAPTIONS[settings.knitMood] || MOOD_CAPTIONS['cozy-cocoa'];
  }
}

function renderStatusHeader(statusData) {
  const gw = statusData.gateway;
  const disk = statusData.disk;
  const audit = statusData.audit;

  const gwBadge = document.getElementById('gateway-mode-badge');
  if (gwBadge) {
    gwBadge.textContent = gw.isLive ? `LIVE · ${gw.badge}` : `SIMULATOR · ${gw.badge}`;
    gwBadge.classList.toggle('is-live', Boolean(gw.isLive));
  }

  const endpointPill = document.getElementById('gateway-endpoint-pill');
  if (endpointPill) {
    endpointPill.textContent = `Gateway: ${gw.gatewayUrl || 'simulator'}`;
    endpointPill.className = `pill ${gw.isLive ? 'pill-live' : 'pill-sim'}`;
  }

  const diskBadge = document.getElementById('disk-wake-badge');
  if (diskBadge) {
    diskBadge.textContent = `SQLite Wake #${disk.bootCount} · ${formatBytes(disk.sizeBytes)}`;
  }

  const vaultBadge = document.getElementById('vault-status-badge');
  if (vaultBadge && audit) {
    vaultBadge.textContent = audit.passed
      ? `Vault ${audit.score}/100 · 0 Secrets`
      : `Vault ${audit.score}/100 · Attention`;
    vaultBadge.classList.toggle('is-warn', !audit.passed);
  }

  renderDiskStats(disk);
  if (audit) renderAudit(audit);
}

function renderDiskStats(disk) {
  if (!disk) return;
  const setText = (id, val) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(val);
  };
  setText('stat-db-path', disk.dbPath);
  setText('stat-db-size', formatBytes(disk.sizeBytes));
  setText('stat-boot-count', `Wake #${disk.bootCount}`);
  setText('stat-note-count', `${disk.noteCount} notes · ${disk.runCount} runs`);
}

function renderConnectors(connected = [], available = []) {
  state.connectors = connected;
  state.available = available;

  const list = document.getElementById('connector-cards');
  const select = document.getElementById('custom-connector-select');

  if (list) {
    const tiles = [];
    for (const c of connected) {
      const badgeClass = c.status === 'simulated' ? 'pill pill-sim' : 'pill pill-live';
      const badgeText = c.managed
        ? `Managed (${c.status})`
        : c.custom
          ? `Custom API (${c.status})`
          : c.status;

      const tile = el('li', { className: 'connector-tile' }, [
        el('div', { className: 'connector-tile-head' }, [
          el('strong', { textContent: c.name }),
          el('span', { className: badgeClass, textContent: badgeText }),
        ]),
        el('div', {
          className: 'item-meta',
          textContent: `Provider: ${c.provider} · ID: ${c.connection_id}`,
        }),
        el('div', {
          className: 'connector-url',
          textContent: c.gateway_base_url,
        }),
        el('div', {
          className: 'item-meta',
          textContent: c.scopes?.length
            ? `Scopes: ${c.scopes.join(', ')}`
            : 'Scopes: managed by Fly.io policy',
        }),
      ]);
      tiles.push(tile);
    }

    for (const a of available) {
      const tile = el('li', { className: 'connector-tile' }, [
        el('div', { className: 'connector-tile-head' }, [
          el('strong', { textContent: `${a.name} (Available)` }),
          el('span', { className: 'pill', textContent: 'Not Attached' }),
        ]),
        el('div', {
          className: 'item-meta',
          textContent: a.description || 'Attach via Fly.io Sprites Connectors dashboard',
        }),
      ]);
      tiles.push(tile);
    }

    if (tiles.length === 0) {
      tiles.push(
        el('li', {
          className: 'connector-tile',
          textContent: 'No connectors discovered yet. Click Re-probe Gateway.',
        })
      );
    }
    list.replaceChildren(...tiles);
  }

  if (select) {
    const options = connected.map((c) =>
      el('option', {
        value: `${c.provider}::${c.connection_id}`,
        textContent: `${c.name} (${c.provider} / ${c.connection_id})`,
      })
    );
    if (options.length === 0) {
      options.push(el('option', { value: '', textContent: 'No connectors available' }));
    }
    select.replaceChildren(...options);
    // Prefer custom_api connector by default if present
    const customMatch = connected.find((c) => c.custom || c.provider === 'custom_api');
    if (customMatch) {
      select.value = `${customMatch.provider}::${customMatch.connection_id}`;
    }
  }
}

function renderAudit(audit) {
  const stamp = document.getElementById('vault-stamp');
  const scoreEl = document.getElementById('audit-score');
  const verdictEl = document.getElementById('audit-verdict');
  const keysEl = document.getElementById('audit-keys-scanned');
  const flaggedCountEl = document.getElementById('audit-flagged-count');
  const authHeadersEl = document.getElementById('audit-auth-headers');
  const flaggedWrap = document.getElementById('audit-flagged-wrap');
  const flaggedList = document.getElementById('audit-flagged-list');
  const envList = document.getElementById('audit-env-names');

  if (stamp) stamp.classList.toggle('is-warn', !audit.passed);
  if (scoreEl) scoreEl.textContent = `${audit.score}/100`;
  if (verdictEl) verdictEl.textContent = audit.verdict;
  if (keysEl) keysEl.textContent = String(audit.environment.totalKeysScanned);
  if (flaggedCountEl) flaggedCountEl.textContent = String(audit.environment.flaggedSecretKeyCount);
  if (authHeadersEl) {
    authHeadersEl.textContent = `${audit.gatewayCompliance.outboundAuthHeadersSent} / ${audit.gatewayCompliance.totalGatewayCalls}`;
  }

  if (flaggedWrap && flaggedList) {
    const flagged = audit.environment.flaggedSecretKeys || [];
    flaggedWrap.hidden = flagged.length === 0;
    flaggedList.textContent = flagged.join(', ');
  }

  if (envList) {
    const flaggedSet = new Set(audit.environment.flaggedSecretKeys || []);
    const chips = (audit.environment.scannedKeyNames || []).map((name) =>
      el('li', {
        className: flaggedSet.has(name) ? 'env-chip is-flagged' : 'env-chip',
        textContent: name,
      })
    );
    envList.replaceChildren(...chips);
  }
}

function renderLatestRun(run) {
  if (!run) return;
  const metaEl = document.getElementById('latest-run-meta');
  const outEl = document.getElementById('latest-run-output');
  const stepsEl = document.getElementById('latest-run-steps');

  if (metaEl) {
    metaEl.textContent = `${run.routine} · ${run.mode} · ${run.latency_ms}ms · ${formatTime(run.created_at)}`;
    metaEl.className = `pill ${run.mode === 'simulator' ? 'pill-sim' : 'pill-live'}`;
  }

  if (outEl) {
    const code = el('code', { textContent: run.summary || 'Completed.' });
    outEl.replaceChildren(code);
  }

  if (stepsEl) {
    const items = (run.steps || []).map((s) =>
      el('li', {
        textContent: `[${s.status || 'ok'}] ${s.tool}: ${s.detail || ''}${
          s.latencyMs ? ` (${s.latencyMs}ms)` : ''
        }`,
      })
    );
    stepsEl.replaceChildren(
      ...(items.length ? items : [el('li', { textContent: 'No tool steps logged.' })])
    );
  }
}

function renderRunHistory(runs = []) {
  state.runs = runs;
  const countEl = document.getElementById('run-history-count');
  const listEl = document.getElementById('run-history-list');
  if (countEl) countEl.textContent = String(runs.length);
  if (!listEl) return;

  if (runs.length === 0) {
    listEl.replaceChildren(el('li', { textContent: 'No workflow runs recorded yet.' }));
    return;
  }

  const nodes = runs.map((r) => {
    const btn = el('button', {
      type: 'button',
      className: 'btn btn-knit btn-small',
      textContent: 'Inspect Run',
      onClick: () => {
        renderLatestRun(r);
        announce(`Loaded run #${r.id} into output viewer`);
      },
    });
    return el('li', { className: 'item-row' }, [
      el('div', { className: 'item-main' }, [
        el('p', {
          className: 'item-title',
          textContent: `#${r.id} · ${r.prompt} (${r.mode})`,
        }),
        el('p', {
          className: 'item-meta',
          textContent: `${r.routine} · ${r.status} · ${r.latency_ms}ms · ${formatTime(r.created_at)}`,
        }),
      ]),
      btn,
    ]);
  });
  listEl.replaceChildren(...nodes);
}

function renderNotes(notes = []) {
  state.notes = notes;
  const listEl = document.getElementById('notes-list');
  if (!listEl) return;

  const q = state.noteFilter.trim().toLowerCase();
  const filtered = q
    ? notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          (n.tags || []).some((t) => t.toLowerCase().includes(q))
      )
    : notes;

  if (filtered.length === 0) {
    listEl.replaceChildren(
      el('li', {
        className: 'note-card',
        textContent: q ? 'No notes match your search filter.' : 'No notes stitched yet.',
      })
    );
    return;
  }

  const cards = filtered.map((n) => {
    const cardClass = [
      'note-card',
      n.status === 'done' ? 'is-done' : '',
      n.status === 'pinned' ? 'is-pinned' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const toggleDoneBtn = el('button', {
      type: 'button',
      className: 'btn btn-knit btn-small',
      textContent: n.status === 'done' ? 'Reopen' : 'Mark Done',
      'aria-label': `${n.status === 'done' ? 'Reopen' : 'Mark done'} note ${n.title}`,
      onClick: async () => {
        const nextStatus = n.status === 'done' ? 'open' : 'done';
        const res = await api(`/api/notes/${n.id}`, {
          method: 'PATCH',
          body: { status: nextStatus },
        });
        renderDiskStats(res.disk);
        await loadNotes();
        announce(`Updated "${n.title}" to ${nextStatus}`);
      },
    });

    const pinBtn = el('button', {
      type: 'button',
      className: 'btn btn-knit btn-small',
      textContent: n.status === 'pinned' ? 'Unpin' : 'Pin',
      'aria-label': `${n.status === 'pinned' ? 'Unpin' : 'Pin'} note ${n.title}`,
      onClick: async () => {
        const nextStatus = n.status === 'pinned' ? 'open' : 'pinned';
        const res = await api(`/api/notes/${n.id}`, {
          method: 'PATCH',
          body: { status: nextStatus },
        });
        renderDiskStats(res.disk);
        await loadNotes();
        announce(`${nextStatus === 'pinned' ? 'Pinned' : 'Unpinned'} "${n.title}"`);
      },
    });

    const delBtn = el('button', {
      type: 'button',
      className: 'btn btn-knit btn-small',
      textContent: 'Delete',
      'aria-label': `Delete note ${n.title}`,
      onClick: async () => {
        const res = await api(`/api/notes/${n.id}`, { method: 'DELETE' });
        renderDiskStats(res.disk);
        await loadNotes();
        announce(`Deleted note "${n.title}"`);
      },
    });

    return el('li', { className: cardClass }, [
      el('div', { className: 'note-head' }, [
        el('strong', { textContent: n.title }),
        el('span', { className: 'pill', textContent: `${n.kind} · ${n.status}` }),
      ]),
      el('p', { className: 'note-body', textContent: n.content || '(no details)' }),
      n.tags?.length
        ? el('p', { className: 'item-meta', textContent: `Tags: ${n.tags.join(', ')}` })
        : null,
      el('div', { className: 'note-actions' }, [pinBtn, toggleDoneBtn, delBtn]),
    ]);
  });

  listEl.replaceChildren(...cards);
}

function renderTraces(traces = []) {
  state.traces = traces;
  const tbody = document.getElementById('traces-tbody');
  if (!tbody) return;

  if (traces.length === 0) {
    tbody.replaceChildren(
      el('tr', {}, [
        el('td', { colspan: '9', textContent: 'No gateway calls recorded yet.' }),
      ])
    );
    return;
  }

  const rows = traces.map((t) => {
    const inspectBtn = el('button', {
      type: 'button',
      className: 'btn btn-knit btn-small',
      textContent: 'Inspect',
      'aria-label': `Inspect gateway trace #${t.id} for ${t.provider} ${t.path}`,
      onClick: () => openTraceDialog(t),
    });

    return el('tr', {}, [
      el('td', { textContent: formatTime(t.created_at) }),
      el('td', {}, [
        el('span', {
          className: `pill ${t.mode === 'simulator' ? 'pill-sim' : 'pill-live'}`,
          textContent: t.mode,
        }),
      ]),
      el('td', { textContent: t.method }),
      el('td', { textContent: t.provider }),
      el('td', { className: 'trace-path', textContent: t.path }),
      el('td', {}, [
        el('span', {
          className: `pill ${t.ok ? 'pill-ok' : 'pill-err'}`,
          textContent: String(t.status_code),
        }),
      ]),
      el('td', { textContent: `${t.latency_ms}ms` }),
      el('td', {}, [
        el('span', {
          className: `pill ${t.auth_header_sent ? 'pill-err' : 'pill-ok'}`,
          textContent: t.auth_header_sent ? 'LEAKED' : 'NONE',
        }),
      ]),
      el('td', {}, [inspectBtn]),
    ]);
  });

  tbody.replaceChildren(...rows);
}

function openTraceDialog(trace) {
  const dialog = document.getElementById('trace-dialog');
  const meta = document.getElementById('trace-dialog-meta');
  const preview = document.getElementById('trace-dialog-preview');
  if (!dialog || !meta || !preview) return;

  const kvPairs = [
    ['Trace ID', `#${trace.id}`],
    ['Gateway Mode', trace.mode],
    ['Provider / Connection', `${trace.provider} / ${trace.connection_id}`],
    ['HTTP Status & Latency', `${trace.status_code} (${trace.latency_ms}ms)`],
    ['Target Gateway URL', trace.target_url],
    ['Authorization Header Sent', trace.auth_header_sent ? 'YES (VIOLATION)' : 'NO (Zero-Secret Verified)'],
  ];

  meta.replaceChildren(
    ...kvPairs.map(([k, v]) =>
      el('div', {}, [el('dt', { textContent: k }), el('dd', { textContent: v })])
    )
  );

  let pretty = trace.response_preview || '';
  try {
    pretty = JSON.stringify(JSON.parse(pretty), null, 2);
  } catch {
    // keep raw string
  }
  preview.replaceChildren(el('code', { textContent: pretty || '(empty preview)' }));
  dialog.showModal();
}

// ---- Box Workbench ----
function renderBoxWorkbench({ folderId, entries = [], analysis, searchLabel = null }) {
  const breadcrumb = document.getElementById('box-breadcrumb');
  const entriesList = document.getElementById('box-entries-list');
  const bucketsList = document.getElementById('box-buckets-list');

  if (breadcrumb) {
    breadcrumb.textContent = searchLabel
      ? `Box Search Results for "${searchLabel}" (${entries.length} match(es))`
      : `Active Box Folder: ${folderId === '0' ? 'Root (0)' : `Folder ${folderId}`} (${entries.length} item(s))`;
  }

  if (entriesList) {
    if (entries.length === 0) {
      entriesList.replaceChildren(
        el('li', { className: 'item-row', textContent: 'No items found in this Box view.' })
      );
    } else {
      const items = entries.map((entry) => {
        const actions = [];
        if (entry.type === 'folder') {
          actions.push(
            el('button', {
              type: 'button',
              className: 'btn btn-knit btn-small',
              textContent: 'Open Folder',
              onClick: () => void loadBoxFolder(entry.id),
            })
          );
        }
        return el('li', { className: 'item-row' }, [
          el('div', { className: 'item-main' }, [
            el('p', {
              className: 'item-title',
              textContent: `${entry.type === 'folder' ? '📁' : '📄'} ${entry.name}`,
            }),
            el('p', {
              className: 'item-meta',
              textContent: `ID: ${entry.id} · ${entry.type === 'folder' ? 'Folder' : formatBytes(entry.size)}`,
            }),
          ]),
          ...actions,
        ]);
      });
      entriesList.replaceChildren(...items);
    }
  }

  if (bucketsList) {
    const recs = analysis?.recommendations || [];
    if (recs.length === 0) {
      bucketsList.replaceChildren(
        el('li', {
          className: 'item-row',
          textContent: 'Load a Box folder or run "Sort Box Files" to see KnitBot folder recommendations.',
        })
      );
    } else {
      const nodes = recs.map((r) =>
        el('li', { className: 'item-row' }, [
          el('div', { className: 'item-main' }, [
            el('p', {
              className: 'item-title',
              textContent: `✨ ${r.targetFolder} (${r.fileCount} file(s))`,
            }),
            el('p', { className: 'item-meta', textContent: r.files.join(', ') }),
            el('p', { className: 'item-meta', textContent: r.reason }),
          ]),
        ])
      );
      bucketsList.replaceChildren(...nodes);
    }
  }
}

async function loadBoxFolder(folderId = '0') {
  state.boxFolderId = String(folderId);
  try {
    const res = await api(`/api/connectors/box/items?folderId=${encodeURIComponent(folderId)}`);
    renderBoxWorkbench({
      folderId: res.folderId,
      entries: res.entries || [],
      analysis: res.analysis,
    });
    await loadTracesAndAudit();
  } catch (err) {
    renderBoxWorkbench({ folderId, entries: [], analysis: null });
    announce(`Box error: ${err.message}`);
  }
}

// ---- GitHub Workbench ----
async function loadGitHubWorkbench() {
  const reposList = document.getElementById('gh-repos-list');
  const issuesList = document.getElementById('gh-issues-list');
  try {
    const [reposRes, issuesRes] = await Promise.all([
      api('/api/connectors/github/repos'),
      api('/api/connectors/github/issues'),
    ]);

    const repos = reposRes.repos || [];
    if (reposList) {
      const repoNodes = repos.map((r) =>
        el('li', { className: 'item-row' }, [
          el('div', { className: 'item-main' }, [
            el('p', { className: 'item-title', textContent: r.full_name }),
            el('p', {
              className: 'item-meta',
              textContent: `${r.language} · ★${r.stars} · ${r.open_issues} open issues`,
            }),
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn-knit btn-small',
            textContent: 'New Issue',
            onClick: () => openGitHubIssueModal(r.full_name),
          }),
        ])
      );
      reposList.replaceChildren(
        ...(repoNodes.length ? repoNodes : [el('li', { className: 'item-row', textContent: 'No repositories found.' })])
      );
    }

    const issues = issuesRes.items || [];
    if (issuesList) {
      const issueNodes = issues.map((i) =>
        el('li', { className: 'item-row' }, [
          el('div', { className: 'item-main' }, [
            el('p', {
              className: 'item-title',
              textContent: `${i.is_pr ? 'PR' : 'Issue'} #${i.number}: ${i.title}`,
            }),
            el('p', {
              className: 'item-meta',
              textContent: `${i.repo} · by ${i.author}${i.labels?.length ? ` · [${i.labels.join(', ')}]` : ''}`,
            }),
          ]),
        ])
      );
      issuesList.replaceChildren(
        ...(issueNodes.length ? issueNodes : [el('li', { className: 'item-row', textContent: 'No open issues or PRs.' })])
      );
    }
    await loadTracesAndAudit();
  } catch (err) {
    if (reposList) {
      reposList.replaceChildren(
        el('li', { className: 'item-row', textContent: `GitHub unavailable: ${err.message}` })
      );
    }
  }
}

function openGitHubIssueModal(defaultRepo = '') {
  const dialog = document.getElementById('github-issue-dialog');
  const repoInput = document.getElementById('gh-issue-repo');
  if (repoInput && defaultRepo) repoInput.value = defaultRepo;
  if (dialog) dialog.showModal();
}

// ---- Data Loaders ----
async function loadBootstrap() {
  const [statusData, notesData, runsData, tracesData] = await Promise.all([
    api('/api/status'),
    api('/api/notes'),
    api('/api/runs'),
    api('/api/traces'),
  ]);
  state.status = statusData;
  applySettingsUI(statusData.settings);
  renderStatusHeader(statusData);
  renderConnectors(statusData.connectors.connected, statusData.connectors.available);
  renderNotes(notesData.notes);
  renderRunHistory(runsData.runs);
  if (runsData.runs.length > 0) {
    renderLatestRun(runsData.runs[0]);
  }
  renderTraces(tracesData.traces);
}

async function loadNotes() {
  const data = await api('/api/notes');
  renderNotes(data.notes);
  renderDiskStats(data.disk);
}

async function loadTracesAndAudit() {
  const [tracesData, auditData] = await Promise.all([
    api('/api/traces'),
    api('/api/security-audit'),
  ]);
  renderTraces(tracesData.traces);
  renderAudit(auditData);
  const vaultBadge = document.getElementById('vault-status-badge');
  if (vaultBadge) {
    vaultBadge.textContent = auditData.passed
      ? `Vault ${auditData.score}/100 · 0 Secrets`
      : `Vault ${auditData.score}/100 · Attention`;
    vaultBadge.classList.toggle('is-warn', !auditData.passed);
  }
}

async function setBusy(busy) {
  const progress = document.getElementById('agent-progress');
  const submitBtn = document.getElementById('goal-submit-btn');
  if (progress) progress.hidden = !busy;
  if (submitBtn) submitBtn.disabled = busy;
  for (const btn of document.querySelectorAll('.btn-routine')) {
    btn.disabled = busy;
  }
}

// ---- Accessible Tablist Wiring ----
function wireTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const activate = (targetTab) => {
    for (const tab of tabs) {
      const active = tab === targetTab;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('is-active', active);
      tab.tabIndex = active ? 0 : -1;
      const panelId = tab.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.hidden = !active;
    }
    if (targetTab.id === 'tab-github') {
      void loadGitHubWorkbench();
    } else if (targetTab.id === 'tab-box') {
      void loadBoxFolder(state.boxFolderId);
    }
  };

  for (let i = 0; i < tabs.length; i += 1) {
    const tab = tabs[i];
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = tabs[(i + 1) % tabs.length];
        activate(next);
        next.focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = tabs[(i - 1 + tabs.length) % tabs.length];
        activate(prev);
        prev.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        activate(tabs[0]);
        tabs[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        activate(tabs[tabs.length - 1]);
        tabs[tabs.length - 1].focus();
      }
    });
  }
}

// ---- Wire Controls & Forms ----
function wireInteractions() {
  // Tackiness Dial
  const dial = document.getElementById('tackiness-dial');
  if (dial) {
    dial.addEventListener('input', () => {
      const level = Number(dial.value);
      document.body.dataset.tackiness = String(level);
      const label = document.getElementById('tackiness-label');
      if (label) label.textContent = TACKINESS_LABELS[level] || TACKINESS_LABELS[2];
    });
    dial.addEventListener('change', async () => {
      const level = Number(dial.value);
      const res = await api('/api/settings', {
        method: 'PATCH',
        body: { tackinessLevel: level },
      });
      applySettingsUI(res.settings);
      announce(`Tackiness set to ${TACKINESS_LABELS[level]}`);
    });
  }

  // Lights toggle
  const lightsBtn = document.getElementById('toggle-lights-btn');
  if (lightsBtn) {
    lightsBtn.addEventListener('click', async () => {
      const next = document.body.dataset.lights !== 'on';
      const res = await api('/api/settings', { method: 'PATCH', body: { lightsEnabled: next } });
      applySettingsUI(res.settings);
      announce(next ? 'Holiday lights playing' : 'Holiday lights paused');
    });
  }

  // Snow toggle
  const snowBtn = document.getElementById('toggle-snow-btn');
  if (snowBtn) {
    snowBtn.addEventListener('click', async () => {
      const next = document.body.dataset.snow !== 'on';
      const res = await api('/api/settings', { method: 'PATCH', body: { snowEnabled: next } });
      applySettingsUI(res.settings);
      announce(next ? 'Snowfall playing' : 'Snowfall paused');
    });
  }

  // Knit-Mood selector
  const moodSelect = document.getElementById('knit-mood-select');
  if (moodSelect) {
    moodSelect.addEventListener('change', async () => {
      const res = await api('/api/settings', {
        method: 'PATCH',
        body: { knitMood: moodSelect.value },
      });
      applySettingsUI(res.settings);
      announce(`Knit-Mood changed to ${moodSelect.value}`);
    });
  }

  // Re-probe Gateway
  const refreshGwBtn = document.getElementById('refresh-gateway-btn');
  if (refreshGwBtn) {
    refreshGwBtn.addEventListener('click', async () => {
      refreshGwBtn.disabled = true;
      try {
        await api('/api/gateway/refresh', { method: 'POST' });
        await loadBootstrap();
        announce('Gateway re-probed and connector catalog refreshed');
      } catch (err) {
        announce(`Gateway refresh failed: ${err.message}`);
      } finally {
        refreshGwBtn.disabled = false;
      }
    });
  }

  // One-click Routines
  for (const btn of document.querySelectorAll('.btn-routine')) {
    btn.addEventListener('click', async () => {
      const routine = btn.dataset.routine;
      if (!routine) return;
      await setBusy(true);
      try {
        const res = await api('/api/agent/routine', {
          method: 'POST',
          body: { routine },
        });
        renderLatestRun(res.run);
        if (routine === 'sort_box' && res.entries) {
          renderBoxWorkbench({ folderId: '0', entries: res.entries, analysis: res.analysis });
        }
        const [runsData, notesData] = await Promise.all([api('/api/runs'), api('/api/notes')]);
        renderRunHistory(runsData.runs);
        renderNotes(notesData.notes);
        renderDiskStats(notesData.disk);
        await loadTracesAndAudit();
        announce(`Completed routine ${routine}`);
      } catch (err) {
        renderLatestRun({
          routine,
          mode: 'error',
          latency_ms: 0,
          created_at: new Date().toISOString(),
          summary: `Error running ${routine}: ${err.message}`,
          steps: [],
        });
        announce(`Routine failed: ${err.message}`);
      } finally {
        await setBusy(false);
      }
    });
  }

  // Natural-language goal form
  const goalForm = document.getElementById('goal-form');
  const goalInput = document.getElementById('goal-input');
  if (goalForm && goalInput) {
    goalForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prompt = goalInput.value.trim();
      if (!prompt) return;
      await setBusy(true);
      try {
        const res = await api('/api/agent/run', {
          method: 'POST',
          body: { prompt },
        });
        renderLatestRun(res.run);
        goalInput.value = '';
        const [runsData, notesData] = await Promise.all([api('/api/runs'), api('/api/notes')]);
        renderRunHistory(runsData.runs);
        renderNotes(notesData.notes);
        renderDiskStats(notesData.disk);
        await loadTracesAndAudit();
        announce('KnitBot 9000 finished your goal');
      } catch (err) {
        announce(`Goal failed: ${err.message}`);
      } finally {
        await setBusy(false);
      }
    });
  }

  // Box Workbench actions
  const boxRootBtn = document.getElementById('box-load-root-btn');
  if (boxRootBtn) {
    boxRootBtn.addEventListener('click', () => void loadBoxFolder('0'));
  }

  const boxSearchForm = document.getElementById('box-search-form');
  const boxSearchInput = document.getElementById('box-search-input');
  if (boxSearchForm && boxSearchInput) {
    boxSearchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = boxSearchInput.value.trim();
      if (!q) return;
      try {
        const res = await api(`/api/connectors/box/search?q=${encodeURIComponent(q)}`);
        renderBoxWorkbench({
          folderId: state.boxFolderId,
          entries: res.entries || [],
          analysis: null,
          searchLabel: q,
        });
        await loadTracesAndAudit();
        announce(`Found ${(res.entries || []).length} Box item(s) for ${q}`);
      } catch (err) {
        announce(`Box search failed: ${err.message}`);
      }
    });
  }

  const boxCreateOpen = document.getElementById('box-create-folder-open-btn');
  const boxDialog = document.getElementById('box-folder-dialog');
  const boxFolderForm = document.getElementById('box-folder-form');
  const boxFolderCancel = document.getElementById('box-folder-cancel-btn');
  if (boxCreateOpen && boxDialog) {
    boxCreateOpen.addEventListener('click', () => {
      const parentInput = document.getElementById('box-folder-parent-input');
      if (parentInput) parentInput.value = state.boxFolderId || '0';
      boxDialog.showModal();
    });
  }
  if (boxFolderCancel && boxDialog) {
    boxFolderCancel.addEventListener('click', () => boxDialog.close('cancel'));
  }
  if (boxFolderForm && boxDialog) {
    boxFolderForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(boxFolderForm);
      try {
        await api('/api/connectors/box/folders', {
          method: 'POST',
          body: {
            name: String(fd.get('name') || ''),
            parentId: String(fd.get('parentId') || '0'),
          },
        });
        boxFolderForm.reset();
        boxDialog.close('created');
        await loadBoxFolder(state.boxFolderId);
        announce('Created Box folder via Sprites Gateway');
      } catch (err) {
        announce(`Create Box folder failed: ${err.message}`);
      }
    });
  }

  // GitHub Workbench actions
  const ghRefreshBtn = document.getElementById('gh-refresh-btn');
  if (ghRefreshBtn) {
    ghRefreshBtn.addEventListener('click', () => void loadGitHubWorkbench());
  }
  const ghNewIssueBtn = document.getElementById('gh-new-issue-btn');
  const ghDialog = document.getElementById('github-issue-dialog');
  const ghIssueForm = document.getElementById('github-issue-form');
  const ghIssueCancel = document.getElementById('gh-issue-cancel-btn');
  if (ghNewIssueBtn) {
    ghNewIssueBtn.addEventListener('click', () => openGitHubIssueModal());
  }
  if (ghIssueCancel && ghDialog) {
    ghIssueCancel.addEventListener('click', () => ghDialog.close('cancel'));
  }
  if (ghIssueForm && ghDialog) {
    ghIssueForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(ghIssueForm);
      try {
        await api('/api/connectors/github/issues', {
          method: 'POST',
          body: {
            repo: String(fd.get('repo') || ''),
            title: String(fd.get('title') || ''),
            body: String(fd.get('body') || ''),
            labels: String(fd.get('labels') || ''),
          },
        });
        ghIssueForm.reset();
        ghDialog.close('created');
        await loadGitHubWorkbench();
        announce('Created GitHub issue via Sprites Gateway');
      } catch (err) {
        announce(`Create GitHub issue failed: ${err.message}`);
      }
    });
  }

  // Custom API Workbench
  const customForm = document.getElementById('custom-api-form');
  const customOut = document.getElementById('custom-api-output');
  if (customForm && customOut) {
    customForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(customForm);
      const selected = String(fd.get('connector') || '');
      const [provider, connectionId] = selected.split('::');
      const method = String(fd.get('method') || 'GET');
      const reqPath = String(fd.get('path') || '').trim();
      const rawBody = String(fd.get('body') || '').trim();

      let parsedBody;
      if (method === 'POST' && rawBody) {
        try {
          parsedBody = JSON.parse(rawBody);
        } catch {
          customOut.replaceChildren(
            el('code', { textContent: 'Error: POST payload must be valid JSON.' })
          );
          return;
        }
      }

      try {
        const res = await api('/api/connectors/custom/call', {
          method: 'POST',
          body: { provider, connectionId, method, path: reqPath, body: parsedBody },
        });
        customOut.replaceChildren(el('code', { textContent: JSON.stringify(res, null, 2) }));
        await loadTracesAndAudit();
        announce(`Custom API ${method} call returned ${res.status}`);
      } catch (err) {
        customOut.replaceChildren(el('code', { textContent: `Error: ${err.message}` }));
      }
    });
  }

  // Ledger Note Form & Search
  const noteForm = document.getElementById('note-form');
  if (noteForm) {
    noteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(noteForm);
      try {
        const res = await api('/api/notes', {
          method: 'POST',
          body: {
            title: String(fd.get('title') || ''),
            kind: String(fd.get('kind') || 'note'),
            content: String(fd.get('content') || ''),
            tags: String(fd.get('tags') || ''),
          },
        });
        noteForm.reset();
        renderDiskStats(res.disk);
        await loadNotes();
        announce(`Stitched note "${res.note.title}" to SQLite ledger`);
      } catch (err) {
        announce(`Save note failed: ${err.message}`);
      }
    });
  }

  const noteSearch = document.getElementById('note-search-input');
  if (noteSearch) {
    noteSearch.addEventListener('input', () => {
      state.noteFilter = noteSearch.value;
      renderNotes(state.notes);
    });
  }

  // Security Audit & Trace Refresh buttons
  const auditBtn = document.getElementById('rerun-audit-btn');
  if (auditBtn) {
    auditBtn.addEventListener('click', async () => {
      await loadTracesAndAudit();
      announce('Zero-secret security audit refreshed');
    });
  }

  const tracesBtn = document.getElementById('refresh-traces-btn');
  if (tracesBtn) {
    tracesBtn.addEventListener('click', async () => {
      await loadTracesAndAudit();
      announce('Gateway traces refreshed');
    });
  }
}

async function init() {
  buildSnowflakes();
  wireDialogFallbacks();
  wireTabs();
  wireInteractions();
  try {
    await loadBootstrap();
    await loadBoxFolder('0');
  } catch (err) {
    announce(`Initialization error: ${err.message}`);
  }
}

void init();
