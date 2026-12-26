import { createSimulator } from './simulator.js';

export const SPRITES_2_GATEWAY = 'http://sprite.internal/v1/gateway';
export const SPRITES_1_GATEWAY = 'https://api.sprites.dev/v1/gateway';

// Strictly forbidden headers: the Sprite must NEVER send raw provider credentials to the gateway.
const FORBIDDEN_AUTH_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'x-api-key',
  'api-key',
  'x-auth-token',
]);

export function sanitizeOutboundHeaders(inputHeaders = {}) {
  const clean = {};
  let strippedAuthAttempt = false;
  for (const [k, v] of Object.entries(inputHeaders || {})) {
    if (v === undefined || v === null) continue;
    const lower = k.toLowerCase();
    if (FORBIDDEN_AUTH_HEADERS.has(lower)) {
      strippedAuthAttempt = true;
      continue;
    }
    clean[k] = String(v);
  }
  return { headers: clean, strippedAuthAttempt };
}

export function sanitizeRelativePath(rawPath) {
  const input = String(rawPath || '').trim();
  if (!input) {
    throw new Error('Connector path is required');
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input) || input.startsWith('//')) {
    throw new Error('Absolute URLs are forbidden; provide a relative provider path');
  }
  const [pathname, query] = input.split('?');
  const segments = pathname.split('/').filter((s) => s.length > 0);
  if (segments.some((s) => s === '..' || s === '.')) {
    throw new Error('Path traversal segments (.. or .) are forbidden');
  }
  const normalizedPath = segments.join('/');
  return query ? `${normalizedPath}?${query}` : normalizedPath;
}

function inferFromGatewayUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return {};
  const match = urlStr.match(/\/v1\/gateway\/([^/]+)\/([^/]+)/);
  if (!match) return {};
  return { provider: match[1].toLowerCase(), connection_id: match[2] };
}

function normalizeConnectorItem(raw, gatewayBaseUrl, defaultStatus = 'connected') {
  if (!raw || typeof raw !== 'object') return null;
  const inferred = inferFromGatewayUrl(raw.gateway_base_url || raw.base_url || raw.url);
  const provider = String(
    raw.provider || raw.service || raw.type || inferred.provider || 'custom_api'
  ).toLowerCase();
  const connectionId = String(
    raw.connection_id || raw.id || raw.connectionId || inferred.connection_id || 'default'
  );
  const baseTrimmed = String(gatewayBaseUrl || '').replace(/\/+$/, '');
  const gatewayUrl = String(
    raw.gateway_base_url ||
      raw.base_url ||
      raw.url ||
      `${baseTrimmed}/${encodeURIComponent(provider)}/${encodeURIComponent(connectionId)}`
  ).replace(/\/+$/, '');

  return {
    provider,
    connection_id: connectionId,
    name: String(raw.name || raw.display_name || raw.label || provider),
    gateway_base_url: gatewayUrl,
    scopes: Array.isArray(raw.scopes) ? raw.scopes.map(String) : [],
    managed: Boolean(raw.managed || raw.is_managed),
    custom: Boolean(raw.custom || provider === 'custom_api' || provider === 'custom' || raw.base_api_url),
    status: String(raw.status || defaultStatus),
    usage_snippet: String(raw.usage_snippet || `curl ${gatewayUrl}/`),
    request_scopes_url: raw.request_scopes_url || null,
  };
}

export function normalizeGatewayList(payload, gatewayBaseUrl) {
  const connected = [];
  const available = [];

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const normalized = normalizeConnectorItem(item, gatewayBaseUrl);
      if (normalized) connected.push(normalized);
    }
    return { connected, available };
  }

  if (!payload || typeof payload !== 'object') {
    return { connected, available };
  }

  const connectedCandidates =
    payload.connected || payload.connectors || payload.connections || payload.ready || [];
  if (Array.isArray(connectedCandidates)) {
    for (const item of connectedCandidates) {
      const normalized = normalizeConnectorItem(item, gatewayBaseUrl);
      if (normalized) connected.push(normalized);
    }
  } else if (connectedCandidates && typeof connectedCandidates === 'object') {
    for (const [providerKey, val] of Object.entries(connectedCandidates)) {
      const list = Array.isArray(val) ? val : [val];
      for (const item of list) {
        const normalized = normalizeConnectorItem(
          { provider: providerKey, ...(typeof item === 'object' ? item : {}) },
          gatewayBaseUrl
        );
        if (normalized) connected.push(normalized);
      }
    }
  }

  const availableCandidates = payload.available || payload.unconfigured || payload.providers || [];
  if (Array.isArray(availableCandidates)) {
    for (const item of availableCandidates) {
      if (!item || typeof item !== 'object') continue;
      available.push({
        provider: String(item.provider || item.id || item.name || 'unknown').toLowerCase(),
        name: String(item.name || item.provider || 'Provider'),
        setup_url: item.setup_url || 'https://fly.io/dashboard',
        description: String(item.description || ''),
      });
    }
  }

  return { connected, available };
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 1500, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const res = await fetchImpl(url, {
      ...options,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text();
    let parsed = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = rawText;
    }
    return { ok: res.ok, status: res.status, data: parsed, rawText, latencyMs };
  } finally {
    clearTimeout(timer);
  }
}

export function createGatewayClient({
  store,
  customGatewayUrl = process.env.SPRITES_GATEWAY_URL,
  simulatorOnly = process.env.SPRITES_SIMULATOR_ONLY === '1',
  skipRemoteProbe = process.env.SPRITES_SKIP_REMOTE_PROBE === '1',
  probeTimeoutMs = 1200,
  requestTimeoutMs = 15000,
  fetchImpl = fetch,
} = {}) {
  const simulator = createSimulator();

  let state = {
    mode: 'simulator', // 'sprites-2' | 'sprites-1' | 'custom-gateway' | 'simulator'
    isLive: false,
    gatewayUrl: null,
    detectedAt: null,
    probeHistory: [],
    connected: [],
    available: [],
  };

  function getStatus() {
    return {
      mode: state.mode,
      isLive: state.isLive,
      badge: state.isLive
        ? state.mode === 'sprites-2'
          ? 'LIVE SPRITES 2 GATEWAY'
          : state.mode === 'sprites-1'
            ? 'LIVE SPRITES 1 GATEWAY'
            : 'LIVE CUSTOM SPRITES GATEWAY'
        : 'LOCAL SANDBOX SIMULATOR',
      gatewayUrl: state.gatewayUrl,
      detectedAt: state.detectedAt,
      probeHistory: state.probeHistory,
      connectedCount: state.connected.length,
      availableCount: state.available.length,
    };
  }

  function getDiscoveredConnectors() {
    return {
      status: getStatus(),
      connected: state.connected,
      available: state.available,
    };
  }

  function findConnector(provider, connectionId = null) {
    const wantedProvider = String(provider || '').toLowerCase();
    if (connectionId) {
      const exact = state.connected.find(
        (c) =>
          c.connection_id === connectionId &&
          (!wantedProvider || c.provider === wantedProvider)
      );
      if (exact) return exact;
    }
    return (
      state.connected.find((c) => c.provider === wantedProvider) ||
      state.connected.find((c) => c.name.toLowerCase().includes(wantedProvider)) ||
      null
    );
  }

  async function detectAndDiscover({ logTrace = true } = {}) {
    const probeHistory = [];
    const trimmedCustom = String(customGatewayUrl || '').trim().replace(/\/+$/, '');

    const candidates = [];
    if (!simulatorOnly && trimmedCustom && trimmedCustom !== 'simulator' && trimmedCustom !== 'off') {
      const modeName = trimmedCustom.includes('sprite.internal')
        ? 'sprites-2'
        : trimmedCustom.includes('api.sprites.dev')
          ? 'sprites-1'
          : 'custom-gateway';
      candidates.push({ mode: modeName, url: trimmedCustom });
    }
    if (!simulatorOnly && !trimmedCustom) {
      candidates.push({ mode: 'sprites-2', url: SPRITES_2_GATEWAY });
      if (!skipRemoteProbe) {
        candidates.push({ mode: 'sprites-1', url: SPRITES_1_GATEWAY });
      }
    }

    for (const candidate of candidates) {
      const listUrl = `${candidate.url}/list`;
      try {
        const result = await fetchJsonWithTimeout(
          listUrl,
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
          },
          probeTimeoutMs,
          fetchImpl
        );
        probeHistory.push({
          mode: candidate.mode,
          url: listUrl,
          reachable: result.ok,
          status: result.status,
          latencyMs: result.latencyMs,
        });

        if (result.ok && result.data && typeof result.data === 'object') {
          const normalized = normalizeGatewayList(result.data, candidate.url);
          state = {
            mode: candidate.mode,
            isLive: true,
            gatewayUrl: candidate.url,
            detectedAt: new Date().toISOString(),
            probeHistory,
            connected: normalized.connected,
            available: normalized.available,
          };
          if (logTrace && store) {
            store.recordGatewayTrace({
              method: 'GET',
              provider: 'gateway',
              connectionId: 'discovery',
              path: 'list',
              targetUrl: listUrl,
              statusCode: result.status,
              latencyMs: result.latencyMs,
              mode: candidate.mode,
              authHeaderSent: false,
              ok: true,
              summary: `Discovered ${normalized.connected.length} connected provider(s) via ${candidate.mode}`,
              responsePreview: normalized.connected.map((c) => `${c.provider}:${c.connection_id}`).join(', '),
            });
          }
          return getDiscoveredConnectors();
        }
      } catch (err) {
        probeHistory.push({
          mode: candidate.mode,
          url: listUrl,
          reachable: false,
          error: err?.name === 'AbortError' ? 'timeout' : err?.message || 'unreachable',
        });
      }
    }

    // Honest Local Sandbox Simulator fallback
    const simList = simulator.getListResponse();
    const normalizedSim = normalizeGatewayList(simList, simList.gateway);
    state = {
      mode: 'simulator',
      isLive: false,
      gatewayUrl: simList.gateway,
      detectedAt: new Date().toISOString(),
      probeHistory,
      connected: normalizedSim.connected,
      available: normalizedSim.available,
    };

    if (logTrace && store) {
      store.recordGatewayTrace({
        method: 'GET',
        provider: 'gateway',
        connectionId: 'discovery',
        path: 'list',
        targetUrl: `${simList.gateway}/list`,
        statusCode: 200,
        latencyMs: 1,
        mode: 'simulator',
        authHeaderSent: false,
        ok: true,
        summary: `Off-Sprite fallback: loaded ${normalizedSim.connected.length} simulated connector(s)`,
        responsePreview: normalizedSim.connected.map((c) => `${c.provider}:${c.connection_id}`).join(', '),
      });
    }

    return getDiscoveredConnectors();
  }

  async function callConnector({
    provider,
    connectionId,
    path: reqPath,
    method = 'GET',
    body = undefined,
    headers = {},
    summary = '',
  }) {
    const cleanMethod = String(method || 'GET').toUpperCase();
    const safePath = sanitizeRelativePath(reqPath);
    const connector = findConnector(provider, connectionId);

    const resolvedProvider = connector?.provider || String(provider || '').toLowerCase();
    const resolvedConnId = connector?.connection_id || connectionId;

    if (!resolvedProvider || !resolvedConnId) {
      const err = new Error(
        `No connected "${provider}" connector discovered. Attach one in your Fly.io org Connectors dashboard and click Refresh.`
      );
      err.statusCode = 404;
      throw err;
    }

    // Strictly strip any auth headers — credentials live ONLY in Fly.io's control plane!
    const { headers: cleanHeaders } = sanitizeOutboundHeaders(headers);
    cleanHeaders.Accept = cleanHeaders.Accept || 'application/json';
    if (body !== undefined && !cleanHeaders['Content-Type']) {
      cleanHeaders['Content-Type'] = 'application/json';
    }

    const base = connector
      ? connector.gateway_base_url.replace(/\/+$/, '')
      : `${String(state.gatewayUrl || '').replace(/\/+$/, '')}/${encodeURIComponent(
          resolvedProvider
        )}/${encodeURIComponent(resolvedConnId)}`;

    const targetUrl = `${base}/${safePath}`;

    if (!state.isLive) {
      const started = Date.now();
      const simRes = simulator.handleRequest({
        provider: resolvedProvider,
        connectionId: resolvedConnId,
        path: safePath,
        method: cleanMethod,
        body,
      });
      const latencyMs = Math.max(1, Date.now() - started);
      const ok = simRes.status >= 200 && simRes.status < 300;
      const trace = store
        ? store.recordGatewayTrace({
            method: cleanMethod,
            provider: resolvedProvider,
            connectionId: resolvedConnId,
            path: safePath,
            targetUrl,
            statusCode: simRes.status,
            latencyMs,
            mode: 'simulator',
            authHeaderSent: false,
            ok,
            summary: summary || `${cleanMethod} ${resolvedProvider}/${safePath} (simulated)`,
            responsePreview: simRes.data,
          })
        : null;

      return {
        ok,
        status: simRes.status,
        data: simRes.data,
        latencyMs,
        mode: 'simulator',
        simulated: true,
        targetUrl,
        authHeaderSent: false,
        trace,
      };
    }

    // Real Fly.io Sprites Gateway HTTP call (ZERO Authorization header!)
    const fetchOpts = {
      method: cleanMethod,
      headers: cleanHeaders,
    };
    if (body !== undefined && cleanMethod !== 'GET' && cleanMethod !== 'HEAD') {
      fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    try {
      const result = await fetchJsonWithTimeout(targetUrl, fetchOpts, requestTimeoutMs, fetchImpl);
      const trace = store
        ? store.recordGatewayTrace({
            method: cleanMethod,
            provider: resolvedProvider,
            connectionId: resolvedConnId,
            path: safePath,
            targetUrl,
            statusCode: result.status,
            latencyMs: result.latencyMs,
            mode: state.mode,
            authHeaderSent: false,
            ok: result.ok,
            summary: summary || `${cleanMethod} ${resolvedProvider}/${safePath}`,
            responsePreview: result.data,
          })
        : null;

      return {
        ok: result.ok,
        status: result.status,
        data: result.data,
        latencyMs: result.latencyMs,
        mode: state.mode,
        simulated: false,
        targetUrl,
        authHeaderSent: false,
        trace,
      };
    } catch (err) {
      const trace = store
        ? store.recordGatewayTrace({
            method: cleanMethod,
            provider: resolvedProvider,
            connectionId: resolvedConnId,
            path: safePath,
            targetUrl,
            statusCode: 502,
            latencyMs: 0,
            mode: state.mode,
            authHeaderSent: false,
            ok: false,
            summary: `Gateway call failed: ${err?.message || 'network error'}`,
            responsePreview: { error: err?.message || 'network error' },
          })
        : null;

      return {
        ok: false,
        status: 502,
        data: { error: err?.message || 'Gateway request failed' },
        latencyMs: 0,
        mode: state.mode,
        simulated: false,
        targetUrl,
        authHeaderSent: false,
        trace,
      };
    }
  }

  return {
    detectAndDiscover,
    getStatus,
    getDiscoveredConnectors,
    findConnector,
    callConnector,
  };
}
