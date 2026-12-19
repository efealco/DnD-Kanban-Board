import { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AI_MODEL, useAISettings, resolveMode, type AIMode } from '../../ai';

interface AISettingsDialogProps {
  onClose: () => void;
}

/** Mounted only while open, so the drafts always start from the saved settings. */
export function AISettingsDialog({ onClose }: AISettingsDialogProps) {
  const { mode, apiKey, setMode, setApiKey, clearApiKey } = useAISettings();
  const [draftMode, setDraftMode] = useState<AIMode>(mode);
  const [draftKey, setDraftKey] = useState(apiKey);

  const save = () => {
    setMode(draftMode);
    setApiKey(draftKey);
    onClose();
  };

  const effective = resolveMode(draftMode, draftKey.trim());
  const keyLooksOff = draftKey.trim().length > 0 && !draftKey.trim().startsWith('sk-');

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>AI settings</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <RadioGroup
            aria-label="AI mode"
            value={draftMode}
            onChange={(event) => setDraftMode(event.target.value as AIMode)}
          >
            <FormControlLabel
              value="demo"
              control={<Radio />}
              label={
                <span>
                  <strong>Demo</strong> (default): canned, deterministic answers. No key needed.
                </span>
              }
            />
            <FormControlLabel
              value="live"
              control={<Radio />}
              label={
                <span>
                  <strong>Live</strong>: answers from Claude ({AI_MODEL}) using your own key.
                </span>
              }
            />
          </RadioGroup>

          {draftMode === 'live' ? (
            <>
              <DialogContentText>
                Your key stays in this browser tab (sessionStorage, cleared when the tab closes). It is sent
                only to api.anthropic.com. This site is static, so the key is never bundled or stored on a server.
              </DialogContentText>
              <TextField
                label="Anthropic API key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={draftKey}
                onChange={(event) => setDraftKey(event.target.value)}
                fullWidth
                helperText={keyLooksOff ? 'This does not look like an Anthropic key (they start with sk-).' : 'Starts with sk-ant-'}
                error={keyLooksOff}
              />
              {effective === 'demo' ? (
                <Alert severity="info">Add a key to use live answers. Until then the app uses demo mode.</Alert>
              ) : null}
            </>
          ) : null}

          <Typography variant="caption" color="text.secondary">
            Live mode can change the board only after you approve each proposed change.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button
          color="error"
          onClick={() => {
            clearApiKey();
            setDraftKey('');
          }}
          disabled={!apiKey && !draftKey}
        >
          Clear key
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
