import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { TaskView } from "@/components/tasks/task-view";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const project = user ? await prisma.project.findFirst({ where: { id, userId: user.id }, select: { id: true, name: true } }) : null;
  if (!project) notFound();
  return <TaskView view={`project:${project.id}`} title={project.name} projectId={project.id} />;
}
