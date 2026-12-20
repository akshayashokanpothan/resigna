// modules/onboarding/index.ts — Public API
export { useFirstRun } from './hooks/use-first-run';
export { FirstRunChecklist } from './components/FirstRunChecklist';
export { NextStepChip } from './components/NextStepChip';
export type { FirstRunStep } from './domain/first-run.domain';
export { HowToUse } from './components/HowToUse';
export { TourLayer } from './components/TourLayer';
export { WelcomeDialog } from './components/WelcomeDialog';
export { useWelcomePending } from './hooks/use-welcome-pending';
