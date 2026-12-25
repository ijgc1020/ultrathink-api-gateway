import { getUiBundleIfLoaded } from './ui_bundle.js';
export const secTableScript = getUiBundleIfLoaded()?.js?.secTable || '';
