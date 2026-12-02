import { IS_BETA } from './release';

export const APP_NAME = 'Resigna';
/** Product name as shown to people: "Resigna Beta" on BA, "Resigna" on GA. */
export const APP_DISPLAY_NAME = IS_BETA ? `${APP_NAME} Beta` : APP_NAME;
export const APP_TAGLINE = 'Transform research into evidence-backed design.';
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
export const LANDING_URL = process.env.NEXT_PUBLIC_LANDING_URL || APP_URL;
/**
 * Where people (and Figma's plugin review) can reach the Resigna team. Shown on the privacy
 * policy and the FigJam plugin help page; leave null to hide the line.
 */
export const SUPPORT_EMAIL: string | null = null;

export const SIDEBAR_WIDTH = 228;
export const SIDEBAR_COLLAPSED_WIDTH = 52;

export const MAX_PROJECT_NAME_LENGTH = 100;
export const MAX_WORKSPACE_NAME_LENGTH = 60;
