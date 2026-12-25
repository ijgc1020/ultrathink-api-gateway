import { getUiBundleIfLoaded } from './ui_bundle.js';
export const STUDIO_CSS = getUiBundleIfLoaded()?.css?.studio || '';
