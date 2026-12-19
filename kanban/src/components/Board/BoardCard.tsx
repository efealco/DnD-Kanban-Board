import { forwardRef, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react';
import { Box, Chip, IconButton, Paper, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import type { Card } from '../../board';
import { checklistProgress, isOverdue, PRIORITY_COLOR, PRIORITY_LABEL, todayIso } from './cardMeta';

export interface BoardCardProps extends HTMLAttributes<HTMLDivElement> {
  card: Card;
  onEdit?: () => void;
  onRemove?: () => void;
  /** Rendered inside the DragOverlay, so it is not interactive. */
  overlay?: boolean;
}

/** Presentational card. Drag behaviour is added by the sortable wrapper in BoardColumn. */
export const BoardCard = forwardRef<HTMLDivElement, BoardCardProps>(function BoardCard(
  { card, onEdit, onRemove, overlay = false, style, ...rest },
  ref,
) {
  // Buttons sit inside the draggable card; stop their events so pressing them never starts a drag.
  const stop = (event: PointerEvent | KeyboardEvent) => event.stopPropagation();
  const progress = checklistProgress(card);
  const overdue = isOverdue(card.dueDate, todayIso());

  return (
    <Paper
      ref={ref}
      elevation={overlay ? 8 : 1}
      {...rest}
      style={style as CSSProperties}
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        p: 1.5,
        cursor: overlay ? 'grabbing' : 'grab',
        userSelect: 'none',
        touchAction: 'none',
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
      }}
    >
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere', fontWeight: 500 }}>
          {card.title}
        </Typography>
        {card.parentId || card.labels.length > 0 || card.dueDate || card.priority !== 'medium' || progress ? (
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
            {card.priority !== 'medium' ? (
              <Chip
                size="small"
                color={PRIORITY_COLOR[card.priority]}
                variant="outlined"
                label={PRIORITY_LABEL[card.priority]}
                aria-label={PRIORITY_LABEL[card.priority]}
              />
            ) : null}
            {card.dueDate ? (
              <Chip
                size="small"
                color={overdue ? 'error' : 'default'}
                variant="outlined"
                label={overdue ? `Overdue ${card.dueDate}` : `Due ${card.dueDate}`}
              />
            ) : null}
            {card.labels.map((label) => (
              <Chip key={label} size="small" label={label} />
            ))}
            {progress ? <Chip size="small" variant="outlined" label={progress} /> : null}
            {card.parentId ? <Chip size="small" variant="outlined" label="Subtask" /> : null}
          </Stack>
        ) : null}
      </Box>
      {onEdit && !overlay ? (
        <IconButton
          size="small"
          aria-label={`Edit card: ${card.title}`}
          onPointerDown={stop}
          onKeyDown={stop}
          onClick={onEdit}
          sx={{ mt: -0.5 }}
        >
          <EditIcon fontSize="small" />
        </IconButton>
      ) : null}
      {onRemove && !overlay ? (
        <IconButton
          size="small"
          aria-label={`Remove card: ${card.title}`}
          onPointerDown={stop}
          onKeyDown={stop}
          onClick={onRemove}
          sx={{ mt: -0.5, mr: -0.5 }}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      ) : null}
    </Paper>
  );
});
