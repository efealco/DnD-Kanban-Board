import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Divider,
  Drawer,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { PRIORITIES, useBoardStore, type Card, type CardId, type CardPatch, type Priority } from '../../board';
import { describeAIError, isAbortError, useAIProvider, type Subtask } from '../../ai';
import { PRIORITY_LABEL } from './cardMeta';

interface CardDrawerProps {
  cardId: CardId | null;
  onClose: () => void;
}

/** Side panel for editing every field of a card. Closed when `cardId` is null or the card is gone. */
export function CardDrawer({ cardId, onClose }: CardDrawerProps) {
  const card = useBoardStore((state) => (cardId ? state.cards[cardId] : undefined));

  return (
    <Drawer anchor="right" open={Boolean(card)} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 420 } } } }}>
      {card ? <CardEditor key={card.id} card={card} onClose={onClose} /> : null}
    </Drawer>
  );
}

function CardEditor({ card, onClose }: { card: Card; onClose: () => void }) {
  const updateCard = useBoardStore((state) => state.updateCard);
  const removeCard = useBoardStore((state) => state.removeCard);
  const addCard = useBoardStore((state) => state.addCard);
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [priority, setPriority] = useState<Priority>(card.priority);
  const [labels, setLabels] = useState(card.labels.join(', '));
  const [dueDate, setDueDate] = useState(card.dueDate ?? '');
  const [newItem, setNewItem] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Give the card a title.');
      return;
    }
    const patch: CardPatch = {
      title: trimmed,
      description: description.trim(),
      priority,
      labels: labels
        .split(',')
        .map((label) => label.trim())
        .filter(Boolean)
        .slice(0, 5),
      dueDate: dueDate || null,
    };
    updateCard(card.id, patch);
    onClose();
  };

  const toggleItem = (itemId: string) => {
    updateCard(card.id, {
      checklist: card.checklist.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item)),
    });
  };

  const removeItem = (itemId: string) => {
    updateCard(card.id, { checklist: card.checklist.filter((item) => item.id !== itemId) });
  };

  const addItem = () => {
    const text = newItem.trim();
    if (!text) return;
    updateCard(card.id, {
      checklist: [...card.checklist, { id: `${card.id}-${Date.now().toString(36)}`, text, done: false }],
    });
    setNewItem('');
  };

  const addSubtasksAsChecklist = (subtasks: Subtask[]) => {
    const now = Date.now().toString(36);
    updateCard(card.id, {
      checklist: [
        ...card.checklist,
        ...subtasks.map((subtask, index) => ({ id: `${card.id}-ai-${now}-${index}`, text: subtask.title, done: false })),
      ],
    });
  };

  return (
    <Box component="form" onSubmit={save} sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 3, pt: 2.5, pb: 1 }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          Edit card
        </Typography>
        <IconButton aria-label="Close card editor" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </Box>

      <Stack spacing={2} sx={{ px: 3, pb: 3, overflowY: 'auto', flexGrow: 1 }}>
        {error ? <Alert severity="warning">{error}</Alert> : null}
        <TextField
          label="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          fullWidth
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
        <TextField
          label="Description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          multiline
          minRows={3}
          fullWidth
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <TextField
            select
            label="Priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as Priority)}
          >
            {PRIORITIES.map((option) => (
              <MenuItem key={option} value={option}>
                {PRIORITY_LABEL[option]}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Due date"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Box>
        <TextField
          label="Labels"
          helperText="Comma-separated, up to five."
          value={labels}
          onChange={(event) => setLabels(event.target.value)}
          fullWidth
        />

        <Divider />
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
          Checklist
        </Typography>
        <Stack spacing={0.5}>
          {card.checklist.map((item) => (
            <Box key={item.id} sx={{ display: 'flex', alignItems: 'center' }}>
              <FormControlLabel
                sx={{ flexGrow: 1, minWidth: 0, mr: 0 }}
                control={<Checkbox checked={item.done} onChange={() => toggleItem(item.id)} />}
                label={<Typography sx={{ overflowWrap: 'anywhere' }}>{item.text}</Typography>}
              />
              <IconButton size="small" aria-label={`Remove checklist item: ${item.text}`} onClick={() => removeItem(item.id)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
        </Stack>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            size="small"
            fullWidth
            label="New checklist item"
            value={newItem}
            onChange={(event) => setNewItem(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addItem();
              }
            }}
          />
          <Button variant="outlined" onClick={addItem} disabled={!newItem.trim()}>
            Add
          </Button>
        </Box>

        <Divider />
        <BreakdownPanel card={card} onAccept={addSubtasksAsChecklist} onCreateCards={(subtasks) => {
          for (const subtask of subtasks) {
            addCard(subtask.title, { description: subtask.description, parentId: card.id, labels: card.labels.slice(0, 5) });
          }
        }} />
      </Stack>

      <Divider />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, p: 2 }}>
        <Button
          color="error"
          startIcon={<DeleteIcon />}
          onClick={() => {
            removeCard(card.id);
            onClose();
          }}
        >
          Delete card
        </Button>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Save
          </Button>
        </Box>
      </Box>
    </Box>
  );
}

type BreakdownState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; subtasks: Subtask[]; selected: boolean[] }
  | { status: 'error'; message: string };

function BreakdownPanel({
  card,
  onAccept,
  onCreateCards,
}: {
  card: Card;
  onAccept: (subtasks: Subtask[]) => void;
  onCreateCards: (subtasks: Subtask[]) => void;
}) {
  const provider = useAIProvider();
  const [state, setState] = useState<BreakdownState>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const run = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading' });
    try {
      const subtasks = await provider.breakDown({
        card,
        board: useBoardStore.getState(),
        signal: controller.signal,
      });
      setState({ status: 'ready', subtasks, selected: subtasks.map(() => true) });
    } catch (error) {
      if (isAbortError(error)) return;
      setState({ status: 'error', message: describeAIError(error) });
    }
  };

  return (
    <Stack spacing={1.5}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
          Break down with AI
        </Typography>
        <Button
          size="small"
          startIcon={state.status === 'loading' ? <CircularProgress size={16} /> : <AutoAwesomeIcon />}
          onClick={run}
          disabled={state.status === 'loading'}
        >
          {state.status === 'ready' ? 'Try again' : 'Suggest subtasks'}
        </Button>
      </Box>

      {state.status === 'error' ? <Alert severity="error">{state.message}</Alert> : null}

      {state.status === 'ready' ? (
        <>
          <Stack spacing={0}>
            {state.subtasks.map((subtask, index) => (
              <FormControlLabel
                key={`${subtask.title}-${index}`}
                control={
                  <Checkbox
                    checked={state.selected[index]}
                    onChange={(event) =>
                      setState((current) =>
                        current.status === 'ready'
                          ? { ...current, selected: current.selected.map((value, i) => (i === index ? event.target.checked : value)) }
                          : current,
                      )
                    }
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {subtask.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {subtask.description}
                    </Typography>
                  </Box>
                }
              />
            ))}
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              disabled={!state.selected.some(Boolean)}
              onClick={() => {
                onAccept(state.subtasks.filter((_, index) => state.selected[index]));
                setState({ status: 'idle' });
              }}
            >
              Add as checklist
            </Button>
            <Button
              variant="outlined"
              disabled={!state.selected.some(Boolean)}
              onClick={() => {
                onCreateCards(state.subtasks.filter((_, index) => state.selected[index]));
                setState({ status: 'idle' });
              }}
            >
              Create linked cards
            </Button>
          </Stack>
        </>
      ) : null}
    </Stack>
  );
}
