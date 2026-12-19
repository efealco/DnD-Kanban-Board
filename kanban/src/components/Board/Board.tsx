import { useState } from 'react';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Box, Typography } from '@mui/material';
import { useBoardStore } from '../../board';
import type { Card, CardId, ColumnId } from '../../board';
import { BoardCard } from './BoardCard';
import { BoardColumn } from './BoardColumn';

interface BoardProps {
  /** Free-text filter; cards whose title does not contain it are hidden. */
  searchQuery: string;
  onEditCard: (cardId: CardId) => void;
}

/**
 * Drag-and-drop board. The store is the single source of truth: drag handlers
 * only call store actions, and the rendered order always comes from the store.
 */
export function Board({ searchQuery, onEditCard }: BoardProps) {
  const columns = useBoardStore((state) => state.columns);
  const cards = useBoardStore((state) => state.cards);
  const moveCard = useBoardStore((state) => state.moveCard);
  const removeCard = useBoardStore((state) => state.removeCard);
  const [activeCardId, setActiveCardId] = useState<CardId | null>(null);

  const sensors = useSensors(
    // A small distance threshold keeps plain clicks (e.g. the buttons on a card) from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const needle = searchQuery.trim().toLowerCase();
  const visibleCards = (cardIds: CardId[]): Card[] =>
    cardIds
      .map((id) => cards[id])
      .filter((card): card is Card => Boolean(card))
      .filter((card) => !needle || card.title.toLowerCase().includes(needle));

  /** Returns the column that owns `id`, where `id` is either a column or a card. */
  const findColumnId = (id: string): ColumnId | undefined => {
    const state = useBoardStore.getState();
    if (state.columns.some((column) => column.id === id)) return id;
    return state.columns.find((column) => column.cardIds.includes(id))?.id;
  };

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveCardId(String(active.id));
  };

  // Cross-column moves happen while dragging so the preview matches the drop.
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const fromColumnId = findColumnId(activeId);
    const toColumnId = findColumnId(overId);
    if (!fromColumnId || !toColumnId || fromColumnId === toColumnId) return;

    const state = useBoardStore.getState();
    const target = state.columns.find((column) => column.id === toColumnId);
    if (!target) return;
    const index = overId === toColumnId ? target.cardIds.length : target.cardIds.indexOf(overId);
    moveCard(activeId, toColumnId, index);
  };

  // Reordering within a column is applied on drop.
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveCardId(null);
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const column = useBoardStore
      .getState()
      .columns.find((candidate) => candidate.cardIds.includes(activeId));
    if (!column || findColumnId(overId) !== column.id) return;

    const fromIndex = column.cardIds.indexOf(activeId);
    const toIndex = column.cardIds.indexOf(overId);
    if (toIndex === -1 || fromIndex === toIndex) return;
    moveCard(activeId, column.id, toIndex);
  };

  const activeCard = activeCardId ? cards[activeCardId] : undefined;
  const noMatches = needle && columns.every((column) => visibleCards(column.cardIds).length === 0);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveCardId(null)}
    >
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        Drag with a mouse or touch, or focus a card, press Space to pick it up, use the arrow keys, then Space to drop.
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          alignItems: 'start',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            sm: 'repeat(2, minmax(0, 1fr))',
            lg: 'repeat(auto-fit, minmax(220px, 1fr))',
          },
        }}
      >
        {columns.map((column) => (
          <BoardColumn
            key={column.id}
            column={column}
            cards={visibleCards(column.cardIds)}
            totalCount={column.cardIds.length}
            onEditCard={onEditCard}
            onRemoveCard={removeCard}
          />
        ))}
      </Box>
      <DragOverlay>{activeCard ? <BoardCard card={activeCard} overlay /> : null}</DragOverlay>
      {noMatches ? (
        <Typography color="text.secondary" sx={{ mt: 2 }}>
          No cards match “{searchQuery.trim()}”.
        </Typography>
      ) : null}
    </DndContext>
  );
}
