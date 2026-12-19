import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Box, Chip, Paper, Typography } from '@mui/material';
import type { Card, Column } from '../../board';
import { BoardCard } from './BoardCard';

interface BoardColumnProps {
  column: Column;
  /** Cards to render, already filtered by the search query and in column order. */
  cards: Card[];
  totalCount: number;
  onEditCard: (cardId: string) => void;
  onRemoveCard: (cardId: string) => void;
}

export function BoardColumn({ column, cards, totalCount, onEditCard, onRemoveCard }: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <Paper
      ref={setNodeRef}
      component="section"
      aria-label={`${column.title} column`}
      variant="outlined"
      sx={{
        p: 1.5,
        minHeight: 240,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        bgcolor: isOver ? 'action.hover' : 'background.default',
        transition: 'background-color 150ms ease',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {column.title}
        </Typography>
        <Chip size="small" label={cards.length === totalCount ? totalCount : `${cards.length} / ${totalCount}`} />
      </Box>

      <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {cards.map((card) => (
            <SortableCard
              key={card.id}
              card={card}
              onEdit={() => onEditCard(card.id)}
              onRemove={() => onRemoveCard(card.id)}
            />
          ))}
        </Box>
      </SortableContext>

      {totalCount === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
          No cards yet
        </Typography>
      ) : null}
    </Paper>
  );
}

function SortableCard({ card, onEdit, onRemove }: { card: Card; onEdit: () => void; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id });

  return (
    <BoardCard
      ref={setNodeRef}
      card={card}
      onEdit={onEdit}
      onRemove={onRemove}
      {...attributes}
      {...listeners}
      // dnd-kit marks the card as a button; it contains buttons, so expose it as a group instead.
      role="group"
      aria-label={card.title}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
    />
  );
}
