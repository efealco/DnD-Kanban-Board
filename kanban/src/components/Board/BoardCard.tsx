import { forwardRef, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react';
import { Box, IconButton, Paper, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';

export interface BoardCardProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  onRemove?: () => void;
  /** Rendered inside the DragOverlay, so it is not interactive. */
  overlay?: boolean;
}

/** Presentational card. Drag behaviour is added by the sortable wrapper in BoardColumn. */
export const BoardCard = forwardRef<HTMLDivElement, BoardCardProps>(function BoardCard(
  { title, onRemove, overlay = false, style, ...rest },
  ref,
) {
  // The remove button sits inside the draggable card; stop its events so that
  // clicking or pressing Enter on it never starts a drag.
  const stop = (event: PointerEvent | KeyboardEvent) => event.stopPropagation();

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
      <Typography variant="body2" sx={{ flexGrow: 1, overflowWrap: 'anywhere' }}>
        {title}
      </Typography>
      {onRemove && !overlay ? (
        <IconButton
          size="small"
          aria-label={`Remove card: ${title}`}
          onPointerDown={stop}
          onKeyDown={stop}
          onClick={onRemove}
          sx={{ mt: -0.5, mr: -0.5 }}
        >
          <DeleteOutlineIcon fontSize="small" />
        </IconButton>
      ) : (
        <Box sx={{ width: 0 }} />
      )}
    </Paper>
  );
});
