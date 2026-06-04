const METADATA_PREFIX = 'iconfont-js-cli metadata:';
const SPRITE_ID = '__iconfont_js_cli_sprite__';

export function renderIconfontScript(result) {
  const metadata = {
    version: 1,
    spriteId: SPRITE_ID,
    icons: result.icons.map((icon) => ({
      type: icon.type,
      source: icon.source,
      sizeBytes: icon.sizeBytes,
      warnings: icon.warnings,
    })),
    skipped: result.skipped.map((item) => ({
      source: item.source,
      sizeBytes: item.sizeBytes,
      reason: item.reason,
    })),
  };

  const symbols = result.icons
    .map((icon) => `<symbol id="${escapeHtmlAttr(icon.type)}" viewBox="${escapeHtmlAttr(icon.viewBox)}"${renderAttrs(icon.symbolAttrs)}>${icon.body}</symbol>`)
    .join('');
  const svgSprite = `<svg id="${SPRITE_ID}" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden;" xmlns="http://www.w3.org/2000/svg">${symbols}</svg>`;
  const encodedMetadata = encodeMetadata(metadata);

  return `/* ${METADATA_PREFIX} ${encodedMetadata} */(function(){var spriteId=${JSON.stringify(SPRITE_ID)};var svgSprite=${JSON.stringify(svgSprite)};function mountIconfontSprite(){if(!document||!document.body)return;var existing=document.getElementById(spriteId);if(existing&&existing.parentNode){existing.parentNode.removeChild(existing)}var container=document.createElement('div');container.innerHTML=svgSprite;var sprite=container.firstElementChild;if(sprite){document.body.insertBefore(sprite,document.body.firstChild)}}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',mountIconfontSprite)}else{mountIconfontSprite()}})();`;
}

export function parseIconfontMetadata(scriptText) {
  const escapedPrefix = METADATA_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = scriptText.match(new RegExp(`/\\*\\s*${escapedPrefix}\\s+([A-Za-z0-9_-]+)\\s*\\*/`));
  if (!match) {
    throw new Error('Missing iconfont-js-cli metadata block');
  }
  return decodeMetadata(match[1]);
}

export function getSpriteId() {
  return SPRITE_ID;
}

function encodeMetadata(metadata) {
  return Buffer.from(JSON.stringify(metadata), 'utf8').toString('base64url');
}

function decodeMetadata(encoded) {
  return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
}

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderAttrs(attrs = {}) {
  const entries = Object.entries(attrs);
  if (entries.length === 0) return '';
  return entries
    .map(([name, value]) => ` ${name}="${escapeHtmlAttr(value)}"`)
    .join('');
}
