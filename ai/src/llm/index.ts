// SERVER-ONLY LLM harness. Never import from the frontend (docs/04).
export * from "./schemas";
export { buildUserMessage, escapeText, graphDsl, simSummary, type ContextInput } from "./context";
export { COMMAND_SYSTEM_PROMPT } from "./prompts/command";
export { runCommand, HarnessError, type HarnessErrorCode, type RunOptions } from "./harness";
export {
  fallbackQuestion,
  InterviewTurnRequestSchema,
  runInterviewTurn,
  TranscriptTurnSchema,
  type InterviewTurnRequest,
  type InterviewTurnResponse,
  type TranscriptTurn,
} from "./interview";
export { ReviewRequestSchema, runReview, type ReviewResponse } from "./review";
export { DIMENSIONS, runScore, ScoreRequestSchema, type Dimension, type RubricItem, type Scorecard } from "./score";
export {
  DEFAULT_MODELS,
  DEFAULT_QUOTAS,
  fallbackName,
  getProvider,
  isConfigured,
  keyEnv,
  modelLadder,
  modelName,
  primaryWaitMs,
  providerName,
  quotaLimits,
  quotaStatus,
} from "./client";
export { applyGuardrails, isDestructive } from "./guardrails";
export { unsupportedNumbers } from "./numbers";
export { ambiguousRefs, guessedRef, type AmbiguousRef } from "./ambiguity";
export { createAnthropicProvider, type MessagesClient } from "./providers/anthropic";
export { createGeminiProvider, type ModelsClient } from "./providers/gemini";
export { createGroqProvider, type ChatClient } from "./providers/groq";
export { createChain, type ChainLink } from "./providers/chain";
export { QuotaGuard, estimateTokens, type QuotaLimits } from "./quota";
export type { LlmProvider, ProviderName } from "./providers/types";
