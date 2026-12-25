import { getUiBundleIfLoaded } from './ui_bundle.js';
export const TOOL_STATE = getUiBundleIfLoaded()?.js?.toolState || '';
