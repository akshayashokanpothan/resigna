import { extractObservationsV1 } from './extract-observations.v1';

/** Every AI task by id. A new version is a new file; old versions stay for replays. */
export const AI_TASKS = {
  [extractObservationsV1.id]: extractObservationsV1,
};

export { extractObservationsV1 };
