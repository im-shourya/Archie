// "Fix this broken system" challenges. A separate entry, so the board loads them on demand. The
// answers (references.ts) are deliberately not exported.
export * from "./types";
export { CHALLENGES, CHALLENGE_LIST, isChallengeId } from "./bank";
export { buildChallenge, gradeChallenge, type ChallengeCheck } from "./grade";
