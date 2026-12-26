import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createSweaterOpsApp } from '../src/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

test('Static frontend assets serve cleanly with strict CSP, security headers, and semantic HTML5', async () => {
  const app = await createSweaterOpsApp({ dbPath: ':memory:', simulatorOnly: true });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);
    assert.equal(htmlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
    const csp = htmlRes.headers.get('content-security-policy') || '';
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /require-trusted-types-for 'script'/);

    const html = await htmlRes.text();
    assert.match(html, /^<!DOCTYPE html>/i);
    assert.match(html, /<html lang="en">/);
    assert.match(html, /<main id="main-content"/);
    assert.match(html, /<dialog id="trace-dialog" closedby="any"/);
    assert.match(html, /<table class="trace-table">/);
    assert.match(html, /<caption>/);
    assert.match(html, /<th scope="col">/);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /id="tackiness-dial"/);
    // Ensure zero inline event handlers (CSP & Modern Web Guidance compliance)
    assert.equal(/\sonclick\s*=/i.test(html), false, 'HTML must not contain inline onclick handlers');

    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);
    const css = await cssRes.text();
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /dialog:modal/);
    assert.match(css, /overscroll-behavior:\s*contain/);

    const jsRes = await fetch(`${baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /application\/javascript/);
    const js = await jsRes.text();
    // Ensure zero dangerous DOM XSS sinks in frontend JS
    assert.equal(/\.innerHTML\s*=/.test(js), false, 'app.js must not assign to innerHTML');
    assert.equal(/\.outerHTML\s*=/.test(js), false, 'app.js must not assign to outerHTML');
    assert.equal(/document\.write\s*\(/.test(js), false, 'app.js must not call document.write');

    const iconRes = await fetch(`${baseUrl}/favicon.svg`);
    assert.equal(iconRes.status, 200);
    assert.match(iconRes.headers.get('content-type') || '', /image\/svg\+xml/);
  } finally {
    await app.close();
  }
});

test('deploy-sprite.sh passes bash syntax check and dry-run for flyctl, ssh, and api modes', () => {
  const scriptPath = path.join(PROJECT_ROOT, 'scripts', 'deploy-sprite.sh');
  assert.ok(fs.existsSync(scriptPath));

  // Syntax check
  execFileSync('bash', ['-n', scriptPath], { stdio: 'pipe' });

  // Dry-run all 3 Sprites 2 modes
  const flyOut = execFileSync(
    'bash',
    [scriptPath, '--mode', 'flyctl', '--org', 'demo-org', '--name', 'knitbot-test', '--dry-run'],
    { encoding: 'utf8' }
  );
  assert.match(flyOut, /fly sprites services register/);
  assert.match(flyOut, /--url-auth public/);

  const sshOut = execFileSync(
    'bash',
    [scriptPath, '--mode', 'ssh', '--org', 'demo-org', '--name', 'knitbot-test', '--dry-run'],
    { encoding: 'utf8' }
  );
  assert.match(sshOut, /demo-org@sprites\.dev/);
  assert.match(sshOut, /sprite service register/);

  const apiOut = execFileSync(
    'bash',
    [scriptPath, '--mode', 'api', '--name', 'knitbot-test', '--dry-run'],
    { encoding: 'utf8' }
  );
  assert.match(apiOut, /Sprites-Api-Version: 2026-12-01/);
  assert.match(apiOut, /services\/http/);
});
