/// <reference types="@figma/plugin-typings" />
/**
 * The plugin's main thread. One plugin for both editors: in FigJam it keeps a
 * board in step with a project (board-main.ts); in a Figma design file it
 * places personas, journey maps and other artifacts as frames (design-main.ts).
 * The panel (ui.ts) talks to Resigna.
 */
import { startBoard } from './board-main';
import { startDesign } from './design-main';

figma.showUI(__html__, { width: 340, height: 460, themeColors: true });

if (figma.editorType === 'figma') startDesign();
else startBoard();
