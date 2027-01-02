import type { Op } from "../graph";
import type { CheckId, Requirements } from "../interview";

export const CHALLENGE_IDS = [
  "shop-checkout",
  "news-site",
  "link-shortener",
  "startup-api",
  "booking-site",
  "image-host",
  "chat-history",
  "order-intake",
  "ticket-sale",
  "social-feed",
] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];

export interface Challenge {
  id: ChallengeId;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  /** What people notice, never the cause. */
  brief: string;
  requirements: Requirements;
  /** The broken design. */
  start: Op[];
  /** Parts a fix may not remove or route around. */
  keep: string[];
  /** The checks that fail at the start. */
  targets: CheckId[];
  /** Ask what fails first before showing peak traffic. Only where something overloads. */
  predict: boolean;
  /** From a nudge to nearly the answer. */
  hints: [string, string, string];
}
