import type { Metadata } from "next";
import { ImportWizard } from "@/components/import/import-wizard";

export const metadata: Metadata = { title: "Import tasks" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-8">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold text-ink">Import tasks from CSV or Excel</h1>
        <p className="text-sm text-muted">
          Each row becomes a task. Rows can be skipped or updated when they match a task you already have.
        </p>
      </header>
      <ImportWizard />
    </div>
  );
}
