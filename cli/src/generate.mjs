import { stat } from 'node:fs/promises';
import path from 'node:path';

import { listSvgFiles, writeTextFile } from './fs-utils.mjs';
import { renderIconfontScript } from './iconfont-script.mjs';
import { assertUniqueIconTypes, parseSvgFile } from './svg.mjs';
import { writePreviewFromScript } from './visualize.mjs';

export async function generateIconfont(options) {
  await assertInputDirectory(options.input);

  const svgFiles = await listSvgFiles(options.input);
  const icons = [];
  const skipped = [];

  for (const filePath of svgFiles) {
    const result = await parseSvgFile(filePath, {
      ...options,
      inputDir: options.input,
    });
    if (result.status === 'accepted') {
      icons.push(result.icon);
    } else {
      skipped.push(result);
    }
  }

  if (icons.length === 0) {
    throw new Error('No accepted SVG files found.');
  }

  assertUniqueIconTypes(icons);

  const outputFile = path.join(options.output, options.file);
  const generationResult = {
    outputFile,
    icons,
    skipped,
  };
  const script = renderIconfontScript(generationResult);
  await writeTextFile(outputFile, script);

  if (options.visualize) {
    const preview = await writePreviewFromScript({
      input: outputFile,
      output: options.output,
      file: 'preview.html',
    });
    generationResult.previewFile = preview.outputFile;
  }

  return generationResult;
}

export async function runGenerateCommand(options, io) {
  const result = await generateIconfont(options);
  io.stdout(`Generated ${result.icons.length} icons to ${result.outputFile}`);
  if (result.previewFile) {
    io.stdout(`Generated preview to ${result.previewFile}`);
  }

  const warnedIcons = result.icons.filter((icon) => icon.warnings.length > 0);
  if (warnedIcons.length > 0) {
    io.stderr(`Warnings: ${warnedIcons.length} icons exceeded warning thresholds or required fallbacks.`);
    for (const icon of warnedIcons) {
      io.stderr(`- ${icon.type} (${icon.source}): ${icon.warnings.join('; ')}`);
    }
  }

  if (result.skipped.length > 0) {
    io.stderr(`Skipped: ${result.skipped.length} files.`);
    for (const item of result.skipped) {
      io.stderr(`- ${item.source}: ${item.reason}`);
    }
  }

  return result;
}

async function assertInputDirectory(input) {
  let inputStat;
  try {
    inputStat = await stat(input);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Input path does not exist: ${input}`);
    }
    throw error;
  }

  if (!inputStat.isDirectory()) {
    throw new Error(`Input path is not a directory: ${input}`);
  }
}
