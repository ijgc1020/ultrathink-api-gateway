import { getUiBundle } from './ui_bundle.js';

export function renderEmbedWidgetJs(origin) {
  const hosted = new URL(origin).hostname.match(/(?:^|\.)eurocompliancestudio\.com$/);
  const api = hosted ? 'https://api.eurocompliancestudio.com' : origin;
  const studio = hosted ? 'https://eurocompliancestudio.com' : origin;
  return '(' + getUiBundle().js.embedInstall + ')(' + JSON.stringify(api) + ',' + JSON.stringify(studio) + ');';
}
