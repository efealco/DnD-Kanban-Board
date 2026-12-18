import { useState, type FormEvent } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';

interface CreateCardDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called with the trimmed, non-empty title. */
  onCreate: (title: string) => void;
}

export function CreateCardDialog({ open, onClose, onCreate }: CreateCardDialogProps) {
  const [title, setTitle] = useState('');
  const trimmed = title.trim();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmed) return;
    onCreate(trimmed);
    setTitle('');
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit}>
        <DialogTitle>New card</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label="Title"
            placeholder="What needs to be done?"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!trimmed}>
            Add card
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
