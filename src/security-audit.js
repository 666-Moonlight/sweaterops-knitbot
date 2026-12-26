// Zero-Secret Vault Audit
// Strictly inspects environment variable NAMES ONLY — NEVER reads, logs, or returns values.

const SAFE_CONFIG_KEYS = new Set([
  'PORT',
  'HOST',
  'DATA_DIR',
  'DB_PATH',
  'NODE_ENV',
  'SPRITES_GATEWAY_URL',
  'SPRITES_SIMULATOR_ONLY',
  'SPRITES_SKIP_REMOTE_PROBE',
  'SPRITE_NAME',
  'FLY_APP_NAME',
  'FLY_REGION',
  'FLY_MACHINE_ID',
  'FLY_ALLOC_ID',
  'PATH',
  'HOME',
  'USER',
  'SHELL',
  'LANG',
  'LC_ALL',
  'TERM',
  'PWD',
  'SHLVL',
  'TZ',
  'TMPDIR',
]);

const SUSPICIOUS_KEY_PATTERNS = [
  /(^|_)(API_?KEY|SECRET|SECRET_KEY|ACCESS_TOKEN|AUTH_TOKEN|REFRESH_TOKEN|PRIVATE_KEY|CLIENT_SECRET|PASSWORD|PASSWD|CREDENTIAL|PAT)(_|$)/i,
  /^(GITHUB|GH|BOX|OPENROUTER|OPENAI|ANTHROPIC|CLAUDE|GEMINI|GOOGLE|SLACK|LINEAR|NOTION|STRIPE|PINECONE|WORKOS|DEEPGRAM|AWS|AZURE|GCP|SPRITES)_.*(KEY|TOKEN|SECRET|AUTH|PASS)/i,
  /^BEARER_/i,
];

// Host/runtime tokens that belong to container/session infrastructure rather than third-party SaaS credentials
const NON_PROVIDER_EXEMPTIONS = new Set([
  'SSH_AUTH_SOCK',
  'DBUS_SESSION_BUS_ADDRESS',
  'GPG_AGENT_INFO',
  'NPM_CONFIG_CACHE',
  'COLORTERM',
  'LS_COLORS',
  'LESSOPEN',
  'LESSCLOSE',
]);

export function classifyEnvKey(keyName) {
  const key = String(keyName);
  if (SAFE_CONFIG_KEYS.has(key) || NON_PROVIDER_EXEMPTIONS.has(key)) {
    return 'safe';
  }
  for (const pattern of SUSPICIOUS_KEY_PATTERNS) {
    if (pattern.test(key)) {
      return 'flagged';
    }
  }
  return 'standard';
}

export function runSecurityAudit({
  envKeys = Object.keys(process.env),
  store,
  gatewayStatus,
} = {}) {
  // Explicitly copy ONLY names, sorted alphabetically. Never dereference process.env[key].
  const namesOnly = [...envKeys].map((k) => String(k)).sort((a, b) => a.localeCompare(b));

  const flaggedSecretKeys = [];
  const safeAppKeys = [];
  const standardSystemKeys = [];

  for (const name of namesOnly) {
    const category = classifyEnvKey(name);
    if (category === 'flagged') {
      flaggedSecretKeys.push(name);
    } else if (SAFE_CONFIG_KEYS.has(name)) {
      safeAppKeys.push(name);
    } else {
      standardSystemKeys.push(name);
    }
  }

  const traceStats = store
    ? store.getTraceStats()
    : { totalCalls: 0, authHeadersSent: 0, successfulCalls: 0, avgLatencyMs: 0, byProvider: [] };
  const diskStats = store ? store.getDiskStats() : null;

  const zeroAuthHeadersVerified = traceStats.authHeadersSent === 0;
  const zeroSecretEnvVars = flaggedSecretKeys.length === 0;

  let score = 100;
  if (!zeroSecretEnvVars) {
    score -= Math.min(60, flaggedSecretKeys.length * 20);
  }
  if (!zeroAuthHeadersVerified) {
    score -= 40;
  }
  score = Math.max(0, score);

  const verdict =
    zeroSecretEnvVars && zeroAuthHeadersVerified
      ? 'PASS — Zero raw third-party credentials inside Sprite'
      : !zeroAuthHeadersVerified
        ? 'FAIL — Outbound Authorization header detected in trace log'
        : `WARN — ${flaggedSecretKeys.length} secret-like env key name(s) present in process environment`;

  return {
    auditedAt: new Date().toISOString(),
    valuesInspected: false,
    valuesExposed: 0,
    score,
    passed: zeroSecretEnvVars && zeroAuthHeadersVerified,
    verdict,
    environment: {
      totalKeysScanned: namesOnly.length,
      flaggedSecretKeyCount: flaggedSecretKeys.length,
      flaggedSecretKeys,
      safeAppKeys,
      standardSystemKeyCount: standardSystemKeys.length,
      // Provide bounded preview of scanned key names (names only, zero values)
      scannedKeyNames: namesOnly.slice(0, 120),
    },
    gatewayCompliance: {
      mode: gatewayStatus?.mode || 'simulator',
      gatewayUrl: gatewayStatus?.gatewayUrl || null,
      liveSpriteGateway: Boolean(gatewayStatus?.isLive),
      totalGatewayCalls: traceStats.totalCalls,
      outboundAuthHeadersSent: traceStats.authHeadersSent,
      zeroAuthHeadersVerified,
      providersContacted: traceStats.byProvider,
    },
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      uptimeSeconds: Math.round(process.uptime()),
      sqlitePersistent: diskStats ? diskStats.persistentDisk : false,
      dbSizeBytes: diskStats ? diskStats.sizeBytes : 0,
      bootCount: diskStats ? diskStats.bootCount : 0,
    },
  };
}
