import { getUiBundleIfLoaded } from './ui_bundle.js';
export const STUDIO_CONTROLS = getUiBundleIfLoaded()?.js?.studioControls || '';
