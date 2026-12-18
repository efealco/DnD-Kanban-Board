import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Chip, Paper, Stack, Typography } from '@mui/material';
import type { Card, Column } from '../../board';
import { BoardCard } from './BoardCard';

interface BoardColumnProps {
  column: Column;
  /** Cards to render, already filtered by the search query and in column order. */
  cards: Card[];
  totalCount: number;
  onRemoveCard: (cardId: string) => void;
}

export function BoardColumn({ column, cards, totalCount, onRemoveCard }: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <Paper
      ref={setNodeRef}
      component="section"
      aria-label={`${column.title} column`}
      variant="outlined"
      sx={{
        width: 280,
        flexShrink: 0,
        p: 1.5,
        minHeight: 240,
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        bgcolor: isOver ? 'action.hover' : 'grey.50',
        transition: 'background-color 150ms ease',
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography component="h2" variant="subtitle1" fontWeight={600}>
          {column.title}
        </Typography>
        <Chip size="small" label={cards.length === totalCount ? totalCount : `${cards.length} / ${totalCount}`} />
      </Stack>

      <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <Stack spacing={1}>
          {cards.map((card) => (
            <SortableCard key={card.id} id={card.id} title={card.title} onRemove={() => onRemoveCard(card.id)} />
          ))}
        </Stack>
      </SortableContext>

      {totalCount === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
          No cards yet
        </Typography>
      ) : null}
    </Paper>
  );
}

function SortableCard({ id, title, onRemove }: { id: string; title: string; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

  return (
    <BoardCard
      ref={setNodeRef}
      title={title}
      onRemove={onRemove}
      {...attributes}
      {...listeners}
      // dnd-kit marks the card as a button; it contains a button, so expose it as a group instead.
      role="group"
      aria-label={title}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
    />
  );
}
