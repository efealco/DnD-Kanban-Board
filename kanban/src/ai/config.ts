/** The one place that names the Claude model. */
export const AI_MODEL = 'claude-opus-5-5';

/** Upper bound on tool-use round trips for one natural-language command. */
export const MAX_TOOL_ITERATIONS = 8;

/** Effort for quick, bounded answers (summaries, subtask lists). */
export const EFFORT_QUICK = 'low' as const;
/** Effort for commands, which may need several tool calls. */
export const EFFORT_COMMAND = 'medium' as const;
