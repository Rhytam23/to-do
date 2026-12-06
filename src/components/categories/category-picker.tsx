"use client";

import { useCategories } from "@/hooks/use-categories";
import { inputClass } from "@/components/ui/styles";

/** Select for one category per task. The dot shows the colour of the chosen category. */
export function CategoryPicker({ value, onChange }: { value: string | null; onChange: (categoryId: string | null) => void }) {
  const { categories, error } = useCategories();
  const selected = categories?.find((c) => c.id === value) ?? null;

  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="h-2.5 w-2.5 shrink-0 rounded-full border border-rule"
        style={selected ? { backgroundColor: selected.color, borderColor: selected.color } : undefined}
      />
      <select
        aria-label="Category"
        className={inputClass}
        value={selected ? selected.id : ""}
        disabled={!categories}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">No category</option>
        {categories?.map((c) => (
          <option key={c.id} value={c.id} style={{ color: c.color }}>
            ● {c.name}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
