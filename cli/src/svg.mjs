import { readFile } from 'node:fs/promises';
import path from 'node:path';

const UNSAFE_ELEMENTS = ['script', 'foreignObject', 'iframe', 'object', 'embed'];
const PRESENTATION_ATTRS = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'opacity',
  'color',
  'vector-effect',
];
const PRESENTATION_ATTR_SET = new Set(PRESENTATION_ATTRS);
const OUTLINE_FALLBACK_ATTRS = {
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.8',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
};

export function toIconType(filePath, prefix = 'icon') {
  const basename = path.basename(filePath).replace(/\.svg$/i, '');
  const normalized = basename
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const cleanPrefix = String(prefix ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!cleanPrefix) return normalized || 'icon';
  return normalized ? `${cleanPrefix}-${normalized}` : cleanPrefix;
}

export async function parseSvgFile(filePath, options) {
  const content = await readFile(filePath, 'utf8');
  const sizeBytes = Buffer.byteLength(content);
  const maxBytes = options.maxSizeKb * 1024;
  const warnBytes = options.warnSizeKb * 1024;
  const source = options.inputDir ? path.relative(options.inputDir, filePath) : filePath;

  if (sizeBytes > maxBytes) {
    return {
      status: 'skipped',
      source,
      sizeBytes,
      reason: `File size ${formatBytes(sizeBytes)} exceeds max size ${options.maxSizeKb} KiB`,
    };
  }

  const parsed = parseSvgContent(content);
  if (!parsed.ok) {
    return {
      status: 'skipped',
      source,
      sizeBytes,
      reason: parsed.reason,
    };
  }

  const warnings = [...parsed.warnings];
  if (sizeBytes > warnBytes) {
    warnings.push(`File size ${formatBytes(sizeBytes)} exceeds warning threshold ${options.warnSizeKb} KiB`);
  }

  return {
    status: 'accepted',
    icon: {
      type: toIconType(source, options.prefix),
      source,
      sizeBytes,
      viewBox: parsed.viewBox,
      symbolAttrs: parsed.symbolAttrs,
      body: parsed.body,
      warnings,
    },
  };
}

export function assertUniqueIconTypes(icons) {
  const firstByType = new Map();
  for (const icon of icons) {
    const existing = firstByType.get(icon.type);
    if (existing) {
      throw new Error(`Duplicate icon type: ${icon.type} (${existing.source}, ${icon.source})`);
    }
    firstByType.set(icon.type, icon);
  }
}

export function parseSvgContent(content) {
  const trimmed = content.trim();
  const match = trimmed.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i);
  if (!match) {
    return { ok: false, reason: 'Invalid SVG root element' };
  }

  const attrs = parseAttributes(match[1]);
  const warnings = [];
  let viewBox = attrs.viewBox ?? attrs.viewbox;
  if (!viewBox) {
    const width = parseSvgLength(attrs.width);
    const height = parseSvgLength(attrs.height);
    if (!width || !height) {
      return { ok: false, reason: 'SVG is missing viewBox and numeric width/height' };
    }
    viewBox = `0 0 ${trimNumber(width)} ${trimNumber(height)}`;
    warnings.push('Derived viewBox from width and height');
  }

  const body = sanitizeSvgBody(match[2]).trim();
  if (!body) {
    return { ok: false, reason: 'SVG symbol body is empty after sanitization' };
  }
  const symbolAttrs = deriveSymbolAttrs(attrs, match[2]);

  return {
    ok: true,
    viewBox: normalizeWhitespace(viewBox),
    symbolAttrs,
    body,
    warnings,
  };
}

export function sanitizeSvgBody(body) {
  let sanitized = body;

  for (const tagName of UNSAFE_ELEMENTS) {
    const paired = new RegExp(`<${tagName}\\b[\\s\\S]*?<\\/${tagName}\\s*>`, 'gi');
    const selfClosing = new RegExp(`<${tagName}\\b[^>]*\\/\\s*>`, 'gi');
    sanitized = sanitized.replace(paired, '').replace(selfClosing, '');
  }

  sanitized = sanitized
    .replace(/\s+on[a-zA-Z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/g, '')
    .replace(/\s+(?:xlink:href|href|src)\s*=\s*(?:"(?:https?:|\/\/|javascript:|data:)[^"]*"|'(?:https?:|\/\/|javascript:|data:)[^']*')/gi, '')
    .replace(/url\(\s*(['"]?)(?:https?:|\/\/)[^)]+\)/gi, 'none');

  return sanitized;
}

function parseAttributes(rawAttrs) {
  const attrs = {};
  const attrPattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = attrPattern.exec(rawAttrs)) !== null) {
    attrs[match[1]] = match[2] ?? match[3] ?? '';
  }
  return attrs;
}

function deriveSymbolAttrs(rootAttrs, rawBody) {
  const symbolAttrs = extractPresentationAttrs(rootAttrs);
  if (Object.keys(symbolAttrs).length > 0) return symbolAttrs;

  if (!hasPaintAttributes(rawBody) && isLikelyCssStyledOutlineIcon(rawBody)) {
    return { ...OUTLINE_FALLBACK_ATTRS };
  }

  return {};
}

function extractPresentationAttrs(attrs) {
  const symbolAttrs = {};
  for (const attrName of PRESENTATION_ATTRS) {
    if (attrs[attrName] !== undefined && isSafePresentationValue(attrs[attrName])) {
      symbolAttrs[attrName] = normalizeWhitespace(attrs[attrName]);
    }
  }

  if (attrs.style) {
    const styleAttrs = parsePresentationStyle(attrs.style);
    for (const attrName of PRESENTATION_ATTRS) {
      if (styleAttrs[attrName] !== undefined && symbolAttrs[attrName] === undefined) {
        symbolAttrs[attrName] = styleAttrs[attrName];
      }
    }
  }

  return symbolAttrs;
}

function parsePresentationStyle(styleText) {
  const attrs = {};
  for (const declaration of String(styleText).split(';')) {
    const [rawName, ...rawValueParts] = declaration.split(':');
    if (!rawName || rawValueParts.length === 0) continue;
    const name = rawName.trim().toLowerCase();
    const value = rawValueParts.join(':').trim();
    if (!PRESENTATION_ATTR_SET.has(name)) continue;
    if (!isSafePresentationValue(value)) continue;
    attrs[name] = normalizeWhitespace(value);
  }
  return attrs;
}

function hasPaintAttributes(rawSvgFragment) {
  return /\s(?:fill|stroke|style)\s*=/i.test(rawSvgFragment);
}

function isLikelyCssStyledOutlineIcon(rawBody) {
  const pathDs = [];
  const pathPattern = /<path\b[^>]*\sd\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match;
  while ((match = pathPattern.exec(rawBody)) !== null) {
    pathDs.push(match[1] ?? match[2] ?? '');
  }

  if (pathDs.length === 0) return false;
  return pathDs.every((d) => !/[zZ]/.test(d));
}

function isSafePresentationValue(value) {
  const normalized = String(value).trim();
  if (!normalized) return false;
  return !/(?:javascript:|data:|https?:|\/\/)/i.test(normalized);
}

function parseSvgLength(rawValue) {
  if (!rawValue) return null;
  const match = String(rawValue).trim().match(/^([0-9]*\.?[0-9]+)(?:px)?$/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function trimNumber(value) {
  return Number.isInteger(value) ? String(value) : String(value).replace(/0+$/, '').replace(/\.$/, '');
}

function normalizeWhitespace(value) {
  return String(value).trim().replace(/\s+/g, ' ');
}

function formatBytes(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}
