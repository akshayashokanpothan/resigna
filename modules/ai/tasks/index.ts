import { answerQuestionV1 } from './answer-question.v1';
import { analyzeSourceV1 } from './analyze-source.v1';
import { checkClaimsV1 } from './check-claims.v1';
import { detectPatternsV1 } from './detect-patterns.v1';
import { draftInsightsV1 } from './draft-insights.v1';
import { draftArtifactV1 } from './draft-artifact.v1';
import { draftPersonaV1 } from './draft-persona.v1';
import { draftStudyGuideV1 } from './draft-study-guide.v1';
import { extractObservationsV1 } from './extract-observations.v1';
import { extractObservationsV2 } from './extract-observations.v2';
import { findGapsV1 } from './find-gaps.v1';
import { suggestOpportunitiesV1 } from './suggest-opportunities.v1';
import { suggestTagsV1 } from './suggest-tags.v1';
import { suggestThemesV1 } from './suggest-themes.v1';
import { writeFindingsIntroV1 } from './write-findings-intro.v1';

/** Every AI task by id@version. A new version is a new file; old versions stay for replays. */
export const AI_TASKS = {
  [`${answerQuestionV1.id}@${answerQuestionV1.version}`]: answerQuestionV1,
  [`${analyzeSourceV1.id}@${analyzeSourceV1.version}`]: analyzeSourceV1,
  [`${extractObservationsV1.id}@${extractObservationsV1.version}`]: extractObservationsV1,
  [`${extractObservationsV2.id}@${extractObservationsV2.version}`]: extractObservationsV2,
  [`${suggestTagsV1.id}@${suggestTagsV1.version}`]: suggestTagsV1,
  [`${suggestThemesV1.id}@${suggestThemesV1.version}`]: suggestThemesV1,
  [`${draftInsightsV1.id}@${draftInsightsV1.version}`]: draftInsightsV1,
  [`${detectPatternsV1.id}@${detectPatternsV1.version}`]: detectPatternsV1,
  [`${findGapsV1.id}@${findGapsV1.version}`]: findGapsV1,
  [`${suggestOpportunitiesV1.id}@${suggestOpportunitiesV1.version}`]: suggestOpportunitiesV1,
  [`${draftPersonaV1.id}@${draftPersonaV1.version}`]: draftPersonaV1,
  [`${draftArtifactV1.id}@${draftArtifactV1.version}`]: draftArtifactV1,
  [`${draftStudyGuideV1.id}@${draftStudyGuideV1.version}`]: draftStudyGuideV1,
  [`${checkClaimsV1.id}@${checkClaimsV1.version}`]: checkClaimsV1,
  [`${writeFindingsIntroV1.id}@${writeFindingsIntroV1.version}`]: writeFindingsIntroV1,
};

export {
  answerQuestionV1,
  analyzeSourceV1,
  checkClaimsV1,
  detectPatternsV1,
  draftArtifactV1,
  draftInsightsV1,
  draftPersonaV1,
  draftStudyGuideV1,
  extractObservationsV1,
  extractObservationsV2,
  findGapsV1,
  suggestOpportunitiesV1,
  suggestTagsV1,
  suggestThemesV1,
  writeFindingsIntroV1,
};
