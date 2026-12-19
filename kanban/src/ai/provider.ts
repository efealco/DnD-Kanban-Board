import type { BoardSnapshot, Card } from '../board/types';
import type { ProposedAction } from './tools';
import type { Subtask } from './schemas';

export type AIMode = 'demo' | 'live';

export interface CommandRequest {
  message: string;
  board: BoardSnapshot;
  signal?: AbortSignal;
}

export interface CommandResult {
  /** Short answer for the user. */
  reply: string;
  /** Changes to review. Nothing has been applied yet. */
  proposals: ProposedAction[];
  /** True when the tool loop hit its iteration limit before the model finished. */
  truncated: boolean;
}

export interface BreakdownRequest {
  card: Card;
  board: BoardSnapshot;
  signal?: AbortSignal;
}

export interface SummaryRequest {
  board: BoardSnapshot;
  signal?: AbortSignal;
  /** Receives text as it arrives. */
  onText: (delta: string) => void;
}

/** The surface the UI depends on. Demo and live implementations both satisfy it. */
export interface AIProvider {
  readonly mode: AIMode;
  runCommand: (request: CommandRequest) => Promise<CommandResult>;
  breakDown: (request: BreakdownRequest) => Promise<Subtask[]>;
  streamSummary: (request: SummaryRequest) => Promise<string>;
}
