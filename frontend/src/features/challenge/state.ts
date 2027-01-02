/** Challenge progress, kept in board.interview so it survives reload. Solved is never stored: it is computed. */
export interface ChallengeState {
  /** The component the user expects to fail first, "skipped", or null while unanswered. */
  prediction: string | null;
  hints: number;
}

export function readChallenge(raw: unknown): ChallengeState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ChallengeState>;
  return {
    prediction: typeof r.prediction === "string" ? r.prediction : null,
    hints: typeof r.hints === "number" ? Math.min(3, Math.max(0, Math.trunc(r.hints))) : 0,
  };
}
