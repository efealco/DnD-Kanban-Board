import { useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  FormControlLabel,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SendIcon from '@mui/icons-material/Send';
import { useBoardStore, type ApplyResult, type BoardAction } from '../../board';
import { describeAIError, isAbortError, useAIProvider, type CommandResult, type ProposedAction } from '../../ai';

const EXAMPLES = [
  'Move all docs tasks to Done and add a card to review the release notes',
  'Set all bug cards to high priority',
  'List what is in progress',
];

type Phase =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'review'; result: CommandResult; selected: boolean[]; request: string }
  | { status: 'applied'; results: ApplyResult[] }
  | { status: 'error'; message: string };

/**
 * Natural-language command bar. The model (or the demo grammar) only proposes
 * changes. They are listed here and applied to the board only when the user
 * clicks Apply, so every mutation is human-approved.
 */
export function CommandBar() {
  const provider = useAIProvider();
  const [input, setInput] = useState('');
  const [phase, setPhase] = useState<Phase>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  const submit = async (event?: FormEvent<HTMLFormElement>, request = input) => {
    event?.preventDefault();
    const message = request.trim();
    if (!message) return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setPhase({ status: 'running' });
    try {
      const result = await provider.runCommand({
        message,
        board: useBoardStore.getState(),
        signal: controller.signal,
      });
      setPhase({
        status: 'review',
        result,
        selected: result.proposals.map(() => true),
        request: message,
      });
    } catch (error) {
      if (isAbortError(error)) return;
      setPhase({ status: 'error', message: describeAIError(error) });
    }
  };

  const cancel = () => {
    controllerRef.current?.abort();
    setPhase({ status: 'idle' });
  };

  const apply = (proposals: ProposedAction[], selected: boolean[]) => {
    const actions: BoardAction[] = proposals
      .filter((_, index) => selected[index])
      .map((proposal) => proposal.action);
    const results = useBoardStore.getState().applyActions(actions);
    setPhase({ status: 'applied', results });
  };

  return (
    <Paper variant="outlined" component="section" aria-label="Board assistant" sx={{ p: 2, mb: 2 }}>
      <Box component="form" onSubmit={submit} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Ask the board to change, e.g. move all docs tasks to Done"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          disabled={phase.status === 'running'}
          slotProps={{ htmlInput: { 'aria-label': 'Ask the board assistant', maxLength: 500 } }}
        />
        <Button
          type="submit"
          variant="contained"
          startIcon={phase.status === 'running' ? <CircularProgress size={16} color="inherit" /> : <SendIcon />}
          disabled={!input.trim() || phase.status === 'running'}
          sx={{ whiteSpace: 'nowrap', minHeight: 40 }}
        >
          Ask AI
        </Button>
      </Box>

      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
        <AutoAwesomeIcon fontSize="small" color="primary" sx={{ alignSelf: 'center' }} />
        {EXAMPLES.map((example) => (
          <Chip
            key={example}
            size="small"
            variant="outlined"
            label={example}
            onClick={() => {
              setInput(example);
              void submit(undefined, example);
            }}
          />
        ))}
      </Stack>

      {phase.status === 'running' ? (
        <Box sx={{ mt: 2 }}>
          <LinearProgress aria-label="Asking the assistant" />
          <Button size="small" onClick={cancel} sx={{ mt: 1 }}>
            Cancel
          </Button>
        </Box>
      ) : null}

      {phase.status === 'error' ? (
        <Alert severity="error" sx={{ mt: 2 }} onClose={() => setPhase({ status: 'idle' })}>
          {phase.message}
        </Alert>
      ) : null}

      {phase.status === 'review' ? (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {phase.result.reply}
          </Typography>
          {phase.result.truncated ? (
            <Alert severity="warning" sx={{ mb: 1 }}>
              The assistant stopped early. Only the proposals below were collected.
            </Alert>
          ) : null}
          {phase.result.proposals.length === 0 ? (
            <Button size="small" onClick={() => setPhase({ status: 'idle' })}>
              Dismiss
            </Button>
          ) : (
            <>
              <Typography variant="overline" color="text.secondary" component="h3">
                Proposed changes ({phase.result.proposals.length})
              </Typography>
              <Stack spacing={0} component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
                {phase.result.proposals.map((proposal, index) => (
                  <li key={proposal.id}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={phase.selected[index]}
                          onChange={(event) =>
                            setPhase((current) =>
                              current.status === 'review'
                                ? {
                                    ...current,
                                    selected: current.selected.map((value, i) => (i === index ? event.target.checked : value)),
                                  }
                                : current,
                            )
                          }
                        />
                      }
                      label={<Typography variant="body2">{proposal.summary}</Typography>}
                    />
                  </li>
                ))}
              </Stack>
              <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                <Button
                  variant="contained"
                  disabled={!phase.selected.some(Boolean)}
                  onClick={() => apply(phase.result.proposals, phase.selected)}
                >
                  Apply {phase.selected.filter(Boolean).length} change{phase.selected.filter(Boolean).length === 1 ? '' : 's'}
                </Button>
                <Button onClick={() => setPhase({ status: 'idle' })}>Discard</Button>
              </Box>
            </>
          )}
        </Box>
      ) : null}

      {phase.status === 'applied' ? (
        <Alert
          severity={phase.results.some((result) => !result.ok) ? 'warning' : 'success'}
          sx={{ mt: 2 }}
          onClose={() => setPhase({ status: 'idle' })}
        >
          {summariseResults(phase.results)}
        </Alert>
      ) : null}
    </Paper>
  );
}

function summariseResults(results: ApplyResult[]): string {
  const applied = results.filter((result) => result.ok).length;
  const failed = results.filter((result) => !result.ok);
  const base = `Applied ${applied} of ${results.length} change${results.length === 1 ? '' : 's'}.`;
  if (failed.length === 0) return base;
  return `${base} Skipped: ${failed.map((result) => result.error).join(' ')}`;
}
