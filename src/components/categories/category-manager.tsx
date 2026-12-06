"use client";

import { useState, type FormEvent } from "react";
import { emitCategoriesChanged, useCategories } from "@/hooks/use-categories";
import { api, ApiError } from "@/lib/http";
import { btnDanger, btnPrimary, btnSecondary, inputClass } from "@/components/ui/styles";
import { CATEGORY_COLORS, CATEGORY_NAME_MAX } from "@/types/category";
import type { TaskCategory } from "@/types/task";

/** Lists, creates, renames, recolours and deletes the user's categories. Meant to sit inside the settings modal. */
export function CategoryManager() {
  const { categories, error: loadError } = useCategories();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, success?: string) {
    setMessage(null);
    try {
      await action();
      emitCategoriesChanged();
      if (success) setMessage(success);
    } catch (err) {
      setMessage(err instanceof ApiError || err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    await run(() => api("/api/categories", { method: "POST", body: { name, color } }), "Category added.");
    setName("");
    setBusy(false);
  }

  return (
    <section aria-labelledby="category-manager-heading" className="space-y-4">
      <h3 id="category-manager-heading" className="text-sm font-semibold text-ink">
        Categories
      </h3>

      <form onSubmit={create} className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-xs text-muted">New category</span>
          <input
            className={inputClass}
            value={name}
            maxLength={CATEGORY_NAME_MAX}
            placeholder="e.g. Work"
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label>
          <span className="mb-1 block text-xs text-muted">Colour</span>
          <input type="color" className="h-9 w-12 cursor-pointer rounded-md border border-rule bg-surface p-1" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <button type="submit" className={btnPrimary} disabled={busy || name.trim() === ""}>
          Add
        </button>
      </form>

      {message && (
        <p role="status" className="text-sm text-muted">
          {message}
        </p>
      )}
      {loadError && (
        <p role="alert" className="text-sm text-danger">
          {loadError}
        </p>
      )}

      {categories === null && !loadError && <p className="text-sm text-muted">Loading categories…</p>}
      {categories?.length === 0 && <p className="text-sm text-muted">No categories yet.</p>}

      <ul className="space-y-2">
        {categories?.map((c) => (
          <CategoryRow key={c.id} category={c} onRun={run} />
        ))}
      </ul>
    </section>
  );
}

function CategoryRow({
  category,
  onRun,
}: {
  category: TaskCategory;
  onRun: (action: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const [name, setName] = useState(category.name);
  const [confirming, setConfirming] = useState(false);

  async function rename() {
    const next = name.trim();
    if (next === "" || next === category.name) {
      setName(category.name);
      return;
    }
    await onRun(() => api(`/api/categories/${category.id}`, { method: "PATCH", body: { name: next } }));
  }

  return (
    <li className="flex flex-wrap items-center gap-2">
      <input
        type="color"
        aria-label={`Colour for ${category.name}`}
        className="h-9 w-10 cursor-pointer rounded-md border border-rule bg-surface p-1"
        defaultValue={category.color}
        onChange={(e) => void onRun(() => api(`/api/categories/${category.id}`, { method: "PATCH", body: { color: e.target.value } }))}
      />
      <input
        aria-label="Category name"
        className={`${inputClass} min-w-0 flex-1`}
        value={name}
        maxLength={CATEGORY_NAME_MAX}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => void rename()}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setName(category.name);
        }}
      />
      {confirming ? (
        <span className="flex items-center gap-1">
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              setConfirming(false);
              void onRun(() => api(`/api/categories/${category.id}`, { method: "DELETE" }), "Category deleted. Its tasks now have no category.");
            }}
          >
            Confirm delete
          </button>
          <button type="button" className={btnSecondary} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </span>
      ) : (
        <button type="button" className={btnDanger} onClick={() => setConfirming(true)}>
          Delete
        </button>
      )}
    </li>
  );
}
