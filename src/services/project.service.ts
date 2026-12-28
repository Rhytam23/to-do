import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import type { Project } from "@/types/project";

/** Projects (lists). Tasks with no project live in the Inbox, which is not a row. */

const PALETTE = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#ec4899", "#14b8a6", "#8b5cf6"];

export async function listProjects(userId: string): Promise<Project[]> {
  const rows = await prisma.project.findMany({
    where: { userId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { tasks: { where: { completedAt: null, deletedAt: null, parentId: null, archivedAt: null, teamId: null } } } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    position: p.position,
    openCount: p._count.tasks,
  }));
}

export async function createProject(userId: string, input: { name: string; color?: string }): Promise<Project> {
  const count = await prisma.project.count({ where: { userId } });
  const project = await prisma.project.create({
    data: {
      userId,
      name: input.name,
      color: input.color ?? PALETTE[count % PALETTE.length],
      position: count,
    },
  });
  return { id: project.id, name: project.name, color: project.color, position: project.position, openCount: 0 };
}

async function findOwnedProject(userId: string, id: string) {
  const project = await prisma.project.findFirst({ where: { id, userId } });
  if (!project) throw errors.notFound("Project");
  return project;
}

export async function updateProject(
  userId: string,
  id: string,
  input: { name?: string; color?: string },
): Promise<Project> {
  await findOwnedProject(userId, id);
  await prisma.project.update({ where: { id }, data: input });
  const all = await listProjects(userId);
  const updated = all.find((p) => p.id === id);
  if (!updated) throw errors.notFound("Project");
  return updated;
}

/** Deleting a project keeps its tasks: they move to the Inbox (projectId becomes null). */
export async function deleteProject(userId: string, id: string): Promise<void> {
  await findOwnedProject(userId, id);
  await prisma.$transaction([
    prisma.task.updateMany({ where: { userId, projectId: id }, data: { projectId: null } }),
    prisma.project.delete({ where: { id } }),
  ]);
}

export async function listTagCounts(userId: string): Promise<{ name: string; count: number }[]> {
  const tags = await prisma.tag.findMany({
    where: { userId },
    include: { _count: { select: { tasks: { where: { task: { completedAt: null, deletedAt: null, parentId: null, archivedAt: null, teamId: null } } } } } },
    orderBy: { name: "asc" },
  });
  return tags.map((t) => ({ name: t.name, count: t._count.tasks })).filter((t) => t.count > 0);
}
