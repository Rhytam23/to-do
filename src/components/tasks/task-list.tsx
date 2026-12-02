"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Task } from "@/types/task";
import { TaskItem } from "./task-item";

interface Props {
  tasks: Task[];
  reorderable: boolean;
  projectNameById: Map<string, string>;
  showProjectNames: boolean;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
  onReorder: (ids: string[]) => void;
}

/** Task rows with drag-and-drop reordering (pointer, touch and keyboard). */
export function TaskList({ tasks, reorderable, projectNameById, showProjectNames, onToggle, onOpen, onReorder }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = tasks.map((t) => t.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(ids, from, to));
  }

  const items = tasks.map((task) => (
    <TaskItem
      key={task.id}
      task={task}
      draggable={reorderable}
      showProject={showProjectNames && task.projectId ? projectNameById.get(task.projectId) ?? null : null}
      onToggle={onToggle}
      onOpen={onOpen}
    />
  ));

  if (!reorderable) {
    return <ul className="space-y-2" aria-label="Tasks">{items}</ul>;
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-2" aria-label="Tasks, drag to reorder">{items}</ul>
      </SortableContext>
    </DndContext>
  );
}
