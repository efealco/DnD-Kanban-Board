import { useEffect, useRef, useState } from 'react';
import { Alert, Button, CircularProgress, Paper, Typography, Box } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { useBoardStore } from '../../board';
import { describeAIError, isAbortError, useAIProvider } from '../../ai';

type Phase =
  | { status: 'idle' }
  | { status: 'streaming'; text: string }
  | { status: 'done'; text: string }
  | { status: 'error'; message: string; text: string };

/** Streams a short standup report for the board, token by token. */
export function SummaryPanel() {
  const provider = useAIProvider();
  const [phase, setPhase] = useState<Phase>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const generate = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setPhase({ status: 'streaming', text: '' });
    let text = '';
    try {
      const final = await provider.streamSummary({
        board: useBoardStore.getState(),
        signal: controller.signal,
        onText: (delta) => {
          text += delta;
          setPhase({ status: 'streaming', text });
        },
      });
      setPhase({ status: 'done', text: final });
    } catch (error) {
      if (isAbortError(error)) {
        setPhase(text ? { status: 'done', text } : { status: 'idle' });
        return;
      }
      setPhase({ status: 'error', message: describeAIError(error), text });
    }
  };

  const streaming = phase.status === 'streaming';
  const text = 'text' in phase ? phase.text : '';

  return (
    <Paper variant="outlined" component="section" aria-labelledby="summary-heading" sx={{ p: 2, mb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Typography id="summary-heading" variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          Standup summary
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {streaming ? (
            <Button size="small" onClick={() => controllerRef.current?.abort()}>
              Stop
            </Button>
          ) : null}
          <Button
            size="small"
            variant="outlined"
            onClick={generate}
            disabled={streaming}
            startIcon={streaming ? <CircularProgress size={14} /> : <AutoAwesomeIcon />}
          >
            {phase.status === 'idle' ? 'Generate' : 'Regenerate'}
          </Button>
        </Box>
      </Box>

      {phase.status === 'error' ? (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {phase.message}
        </Alert>
      ) : null}

      {text ? (
        <Typography
          component="div"
          variant="body2"
          aria-live="polite"
          aria-busy={streaming}
          sx={{ mt: 1.5, whiteSpace: 'pre-line', lineHeight: 1.7 }}
        >
          {text}
        </Typography>
      ) : phase.status === 'idle' ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Generate a short report of what is done, in progress and at risk.
        </Typography>
      ) : null}
    </Paper>
  );
}
