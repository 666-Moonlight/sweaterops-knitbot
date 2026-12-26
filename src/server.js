import { createSweaterOpsApp } from './app.js';

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';

const app = await createSweaterOpsApp();

await new Promise((resolve, reject) => {
  app.server.once('error', reject);
  app.server.listen(PORT, HOST, () => {
    app.server.off('error', reject);
    resolve();
  });
});

const status = app.gateway.getStatus();
const disk = app.store.getDiskStats();
console.log(
  `[SweaterOps KnitBot 9000] Listening on http://${HOST}:${PORT} | Gateway: ${status.badge} | SQLite: ${disk.dbPath} (Wake #${disk.bootCount})`
);

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[SweaterOps KnitBot 9000] Received ${signal}, shutting down cleanly...`);
  try {
    await app.close();
  } finally {
    process.exit(0);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
