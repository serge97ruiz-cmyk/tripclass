/**
 * Search scoring configuration. Weights are relative: the final score is
 * normalised over the criteria the user actually specified, so adding or
 * removing a criterion never requires re-balancing the others.
 *
 * Change these values to tune ranking; tests in tests/scoring.test.ts
 * document the expected behaviour.
 */
export const SCORE_WEIGHTS = {
  destination: 15,
  interests: 15,
  budget: 20,
  group_type: 15,
  participants: 15,
  duration: 10,
  season: 5,
  origin: 5,
  accommodation: 5,
  transport: 5,
  meal_plan: 5,
  activities: 10,
  availability: 5,
  keywords: 5,
} as const;
export type ScoreCriterion = keyof typeof SCORE_WEIGHTS;
export type ScoreWeights = Record<ScoreCriterion, number>;

export const SCORE_TUNING = {
  /** Budget: price up to budget × (1 + tolerance) is a partial match. */
  budgetTolerance: 0.1,
  /** Participants: up to this fraction outside the range is a partial match. */
  participantsTolerance: 0.2,
  /** Duration: factor by absolute difference in days (index = |diff|). */
  durationFactors: [1, 0.6, 0.3] as readonly number[],
  /** Factor applied when the information needed to evaluate is missing. */
  unknownFactor: 0.5,
  /** Alternatives below this score are not shown. */
  minAlternativeScore: 35,
  maxAlternatives: 6,
} as const;
