import { strict as assert } from 'node:assert';
import { execFile, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';

const execFileAsync = promisify(execFile);
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const cliRoot = path.resolve(currentDir, '..');
const binPath = path.join(cliRoot, 'bin', 'iconfont-js-cli.mjs');
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function createTempDir() {
  return mkdtemp(path.join(tmpdir(), 'iconfont-e2e-'));
}

async function writeSvg(filePath, body, attrs = 'viewBox="0 0 24 24"') {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `<svg ${attrs} xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
}

test('generated iconfont runtime renders through SVG use and preview search works', async () => {
  const projectDir = await createTempDir();
  const inputDir = path.join(projectDir, 'src', 'icons');
  const outputDir = path.join(projectDir, 'public', 'iconfont-js');
  await writeSvg(path.join(inputDir, 'home.svg'), '<path d="M2 2h20v20H2z"/>');
  await writeSvg(path.join(inputDir, 'search.svg'), '<circle cx="10" cy="10" r="7"/><path d="M15 15l7 7"/>');

  const { stdout, stderr } = await execFileAsync(process.execPath, [
    binPath,
    'generate',
    '--input',
    inputDir,
    '--output',
    outputDir,
    '--visualize',
  ], { cwd: projectDir });

  assert.match(stdout, /Generated 2 icons/);
  assert.equal(stderr, '');

  const iconfontScript = await readFile(path.join(outputDir, 'iconfont.js'), 'utf8');
  assert.match(iconfontScript, /icon-home/);
  assert.match(iconfontScript, /icon-search/);

  const smokeHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <script src="./iconfont.js"></script>
</head>
<body>
  <svg id="smoke-icon" width="32" height="32" aria-hidden="true">
    <use id="smoke-use" href="#icon-home" xlink:href="#icon-home"></use>
  </svg>
</body>
</html>`;
  await writeFile(path.join(outputDir, 'smoke.html'), smokeHtml);

  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    await page.navigate(pathToFileURL(path.join(outputDir, 'smoke.html')).href);
    await page.waitForExpression('Boolean(document.querySelector("#__iconfont_js_cli_sprite__ symbol#icon-home"))');
    const useBox = await page.evaluate(`(() => {
      const box = document.querySelector('#smoke-use').getBBox();
      return { width: box.width, height: box.height };
    })()`);
    assert.ok(useBox.width > 0);
    assert.ok(useBox.height > 0);

    await page.navigate(pathToFileURL(path.join(outputDir, 'preview.html')).href);
    await page.waitForExpression('document.querySelectorAll(".icon-card").length === 2');
    await page.waitForExpression('window.__iconfontPreviewReady === true');
    assert.equal(await page.evaluate('document.querySelectorAll(".icon-card").length'), 2);
    await page.evaluate(`document.querySelector('#iconfont-preview-search').focus()`);
    await page.send('Input.insertText', { text: 'search' });
    await page.waitForExpression('document.querySelectorAll(".icon-card:not([hidden])").length === 1');
    const filteredCards = await page.evaluate(`(() => {
      return Array.from(document.querySelectorAll('.icon-card')).map((card) => ({
        type: card.querySelector('.icon-type').textContent,
        hidden: card.hidden,
        search: card.dataset.search,
      }));
    })()`);
    assert.deepEqual(filteredCards, [
      { type: 'icon-home', hidden: true, search: 'icon-home home.svg' },
      { type: 'icon-search', hidden: false, search: 'icon-search search.svg' },
    ]);
  } finally {
    await browser.close();
  }
});

async function launchChrome() {
  const userDataDir = await createTempDir();
  const port = await getFreePort();
  let stderr = '';
  const child = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-address=127.0.0.1',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  child.on('error', (error) => {
    throw error;
  });
  child.stderr?.on('data', (chunk) => {
    stderr += String(chunk);
  });

  try {
    await waitForChromeCdp(port, child);
  } catch (error) {
    child.kill('SIGTERM');
    throw new Error(`${error.message}${stderr ? `\nChrome stderr:\n${stderr}` : ''}`);
  }

  return {
    async newPage() {
      const target = await createChromeTarget(port);
      const cdp = await connectCdp(target.webSocketDebuggerUrl);
      await cdp.send('Page.enable');
      await cdp.send('Runtime.enable');
      await cdp.send('Page.bringToFront');
      return {
        async navigate(url) {
          await cdp.send('Page.navigate', { url });
          await waitFor(async () => {
            const readyState = await evaluate(cdp, 'document.readyState');
            return readyState === 'complete';
          });
        },
        evaluate: (expression) => evaluate(cdp, expression),
        send: (method, params) => cdp.send(method, params),
        waitForExpression: (expression) => waitFor(async () => Boolean(await evaluate(cdp, expression))),
      };
    },
    async close() {
      child.kill('SIGTERM');
    },
  };
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address.port;
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

async function waitForChromeCdp(port, child) {
  let lastError;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Chrome exited before CDP was ready with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await delay(50);
  }
  throw new Error(`Chrome DevTools Protocol was not ready on port ${port}: ${lastError?.message ?? 'timeout'}`);
}

async function createChromeTarget(port) {
  const url = `http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`;
  const response = await fetch(url, { method: 'PUT' });
  if (!response.ok) {
    throw new Error(`Failed to create Chrome target: HTTP ${response.status}`);
  }
  return response.json();
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    let nextId = 1;

    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId;
          nextId += 1;
          ws.send(JSON.stringify({ id, method, params }));
          return new Promise((resolveMessage, rejectMessage) => {
            pending.set(id, { resolve: resolveMessage, reject: rejectMessage });
          });
        },
      });
    });

    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (!message.id || !pending.has(message.id)) return;
      const callbacks = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) {
        callbacks.reject(new Error(message.error.message));
      } else {
        callbacks.resolve(message.result);
      }
    });

    ws.addEventListener('error', () => {
      reject(new Error('Failed to connect to Chrome DevTools Protocol'));
    });
  });
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text ?? 'Runtime.evaluate failed');
  }
  return result.result.value;
}

async function waitFor(predicate) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await predicate()) return;
    await delay(50);
  }
  throw new Error('Timed out waiting for browser condition');
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
