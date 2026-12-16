import { runGenerateCommand } from './generate.mjs';
import { runVisualizeCommand } from './visualize.mjs';

import { runSearchCommand } from './search.mjs';

const COMMANDS = new Set(['generate', 'visualize', 'search']);

const HELP_TEXT = `iconfont-js-cli

Usage:
  iconfont-js-cli generate --input <svg-dir> [--output public/iconfont-js] [--visualize]
  iconfont-js-cli visualize --input <iconfont-js-file> [--output <dir>]
  iconfont-js-cli search --config <catalog.json> [--query <terms>] [--preview <new.html>]

Commands:
  search      Look up existing symbols and their project-specific uses (JSON)
  generate    Generate an Ant Design createFromIconfontCN-compatible iconfont.js
  visualize   Generate preview.html from a generated iconfont.js

Options:
  --input <path>        Required input directory or file
  --output <dir>        Output directory
  --file <name>         Output filename
  --prefix <prefix>     Icon type prefix, default: icon
  --warn-size-kb <n>    Warn above this size, default: 50
  --max-size-kb <n>     Skip above this size, default: 100
  --visualize           Generate preview.html after generate
  --help                Show this help
`;

export function printHelp(io) {
  io.stdout(HELP_TEXT);
}

export function parseArgs(argv) {
  const options = {
    flags: new Set(),
    values: {},
    positionals: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) {
      options.positionals.push(arg);
      continue;
    }

    const optionName = arg.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      options.flags.add(optionName);
      continue;
    }

    options.values[optionName] = next;
    index += 1;
  }

  return options;
}

function readNumberOption(options, key, defaultValue) {
  const raw = options.values[key];
  if (raw === undefined) return defaultValue;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid numeric option: --${key}`);
  }
  return value;
}

export function buildGenerateOptions(parsed) {
  if (!parsed.values.input) {
    throw new Error('Missing required option: --input');
  }

  return {
    input: parsed.values.input,
    output: parsed.values.output ?? 'public/iconfont-js',
    file: parsed.values.file ?? 'iconfont.js',
    prefix: parsed.values.prefix ?? 'icon',
    warnSizeKb: readNumberOption(parsed, 'warn-size-kb', 50),
    maxSizeKb: readNumberOption(parsed, 'max-size-kb', 100),
    visualize: parsed.flags.has('visualize'),
  };
}

export function buildVisualizeOptions(parsed) {
  if (!parsed.values.input) {
    throw new Error('Missing required option: --input');
  }

  return {
    input: parsed.values.input,
    output: parsed.values.output,
    file: parsed.values.file ?? 'preview.html',
  };
}

export async function runCli(argv, io = defaultIo(), handlers = {}) {
  const parsed = parseArgs(argv);

  if (parsed.flags.has('help') || parsed.positionals[0] === 'help') {
    printHelp(io);
    return 0;
  }

  const command = parsed.positionals[0];
  if (!command) {
    io.stderr('Missing command. Use --help for usage.');
    return 1;
  }

  if (!COMMANDS.has(command)) {
    io.stderr(`Unknown command: ${command}`);
    return 1;
  }

  try {
    if (command === 'search') {
      await (handlers.search ?? runSearchCommand)(parsed, io);
      return 0;
    }

    if (command === 'generate') {
      const options = buildGenerateOptions(parsed);
      await (handlers.generate ?? runGenerateCommand)(options, io);
      return 0;
    }

    const options = buildVisualizeOptions(parsed);
    await (handlers.visualize ?? runVisualizeCommand)(options, io);
    return 0;
  } catch (error) {
    io.stderr(error.message);
    return 1;
  }
}

function defaultIo() {
  return {
    stdout: (message) => process.stdout.write(`${message}\n`),
    stderr: (message) => process.stderr.write(`${message}\n`),
  };
}
