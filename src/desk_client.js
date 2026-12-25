import { getUiBundleIfLoaded } from './ui_bundle.js';
export const DESK_CLIENT = getUiBundleIfLoaded()?.js?.deskClient || '';
