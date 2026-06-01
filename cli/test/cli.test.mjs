import { strict as assert } from 'node:assert';
import test from 'node:test';

import { runCli } from '../src/cli.mjs';

function createIo() {
  const stdout = [];
  const stderr = [];
  return {
    stdout,
    stderr,
    io: {
      stdout: (message) => stdout.push(String(message)),
      stderr: (message) => stderr.push(String(message)),
    },
  };
}

test('cli prints help and exits 0 for --help', async () => {
  const { io, stdout, stderr } = createIo();

  const exitCode = await runCli(['--help'], io);

  assert.equal(exitCode, 0);
  assert.match(stdout.join('\n'), /iconfont-js-cli generate --input/);
  assert.equal(stderr.join(''), '');
});

test('cli rejects missing command', async () => {
  const { io, stderr } = createIo();

  const exitCode = await runCli([], io);

  assert.equal(exitCode, 1);
  assert.match(stderr.join('\n'), /Missing command/);
});

test('cli rejects unknown command', async () => {
  const { io, stderr } = createIo();

  const exitCode = await runCli(['unknown'], io);

  assert.equal(exitCode, 1);
  assert.match(stderr.join('\n'), /Unknown command: unknown/);
});

test('generate requires --input', async () => {
  const { io, stderr } = createIo();

  const exitCode = await runCli(['generate'], io);

  assert.equal(exitCode, 1);
  assert.match(stderr.join('\n'), /Missing required option: --input/);
});

test('visualize requires --input', async () => {
  const { io, stderr } = createIo();

  const exitCode = await runCli(['visualize'], io);

  assert.equal(exitCode, 1);
  assert.match(stderr.join('\n'), /Missing required option: --input/);
});

test('cli rejects invalid numeric options', async () => {
  const { io, stderr } = createIo();

  const exitCode = await runCli(['generate', '--input', 'icons', '--max-size-kb', 'nope'], io);

  assert.equal(exitCode, 1);
  assert.match(stderr.join('\n'), /Invalid numeric option: --max-size-kb/);
});
