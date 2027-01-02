import { applyBatch, buildTemplate, emptyGraph, PROBLEMS, TEMPLATES, type Graph, type Op, type ProblemId, type TemplateId } from "@archie/simulator";
import { graphToBatches } from "@archie/simulator/export";
import { BOARD_SCHEMA_VERSION, getRepository, newId, type Board } from "@archie/database";
import type { InterviewState } from "@/features/interview/state";

/** Create and persist a new board, optionally from a template (FR-040, FR-041). */
export async function createBoard(template?: TemplateId): Promise<string> {
  const repo = await getRepository();
  const now = Date.now();
  const graph = template ? buildTemplate(template) : emptyGraph();
  const board: Board = {
    id: newId(),
    name: template ? TEMPLATES[template].name : "Untitled board",
    schemaVersion: BOARD_SCHEMA_VERSION,
    graph,
    mode: "design",
    problemId: null,
    interview: null,
    createdAt: now,
    updatedAt: now,
  };
  await repo.saveBoard(board);
  if (template) {
    await repo.appendEvent(board.id, {
      id: newId(),
      at: now,
      utterance: null,
      source: "template",
      ops: TEMPLATES[template].ops,
      versionAfter: graph.version,
    });
  }
  return board.id;
}

/**
 * Create an interview board (F-10, docs/34 Step 6): empty design, the problem's peak workload as
 * its first event, and the first question (a deterministic hint, no AI call) in the transcript.
 */
export async function createInterviewBoard(problemId: ProblemId): Promise<string> {
  const problem = PROBLEMS[problemId];
  const repo = await getRepository();
  const now = Date.now();
  const ops: Op[] = [{ type: "setWorkload", rps: problem.requirements.peakRps, readRatio: problem.requirements.readRatio, peakMultiplier: 1 }];
  const result = applyBatch(emptyGraph(), ops);
  if (!result.ok) throw new Error(result.errors[0]?.message ?? "could not apply the workload");
  const interview: InterviewState = {
    startedAt: now,
    transcript: [{ role: "interviewer", text: problem.hints[0]!.question, at: now, source: "hint" }],
    turnsUsed: 0,
    scorecard: null,
  };
  const board: Board = {
    id: newId(),
    name: problem.title.replace(/^Design (a |an )?/, "").replace(/^./, (c) => c.toUpperCase()),
    schemaVersion: BOARD_SCHEMA_VERSION,
    graph: result.graph,
    mode: "interview",
    problemId,
    interview,
    createdAt: now,
    updatedAt: now,
  };
  await repo.saveBoard(board);
  await repo.appendEvent(board.id, { id: newId(), at: now, utterance: null, source: "template", ops, versionAfter: result.graph.version });
  return board.id;
}

/**
 * Create a challenge board: a broken design to fix. A design board that carries the challenge id,
 * so nothing about stored boards changes. Null when there is no such challenge.
 */
export async function createChallengeBoard(id: string): Promise<string | null> {
  const { CHALLENGES, isChallengeId } = await import("@archie/simulator/challenges");
  if (!isChallengeId(id)) return null;
  const { title, start, requirements, predict } = CHALLENGES[id];
  // With a question to answer first, the board starts quiet so its colours don't give it away.
  const rps = requirements.peakRps * (predict ? 0.1 : 1);
  const ops: Op[] = [...start, { type: "setWorkload", rps, readRatio: requirements.readRatio, peakMultiplier: 1 }];
  const result = applyBatch(emptyGraph(), ops);
  if (!result.ok) throw new Error(result.errors[0]?.message ?? "could not build the challenge");
  const repo = await getRepository();
  const now = Date.now();
  const board: Board = {
    id: newId(),
    name: title,
    schemaVersion: BOARD_SCHEMA_VERSION,
    graph: result.graph,
    mode: "design",
    problemId: id,
    interview: null,
    createdAt: now,
    updatedAt: now,
  };
  await repo.saveBoard(board);
  await repo.appendEvent(board.id, { id: newId(), at: now, utterance: null, source: "template", ops, versionAfter: result.graph.version });
  return board.id;
}

/**
 * Save a copy of someone else's design as a new board: Duplicate on a shared link (FR-042) and
 * Open file (JSON import). The graph is rebuilt from ops so History and replay start from them.
 */
export async function createBoardFromGraph(name: string, graph: Graph): Promise<string> {
  const repo = await getRepository();
  const now = Date.now();
  const id = newId();
  let rebuilt = emptyGraph();
  const events = [];
  for (const ops of graphToBatches(graph)) {
    const r = applyBatch(rebuilt, ops);
    if (!r.ok) throw new Error(r.errors[0]?.message ?? "could not rebuild the board");
    rebuilt = r.graph;
    events.push({ id: newId(), at: now, utterance: null, source: "template" as const, ops, versionAfter: rebuilt.version });
  }
  const board: Board = {
    id,
    name: name.slice(0, 80) || "Untitled board",
    schemaVersion: BOARD_SCHEMA_VERSION,
    graph: rebuilt,
    mode: "design",
    problemId: null,
    interview: null,
    createdAt: now,
    updatedAt: now,
  };
  await repo.saveBoard(board);
  for (const event of events) await repo.appendEvent(id, event);
  return id;
}
