"use client";

import { CategoryManager } from "@/components/categories/category-manager";
import { SettingsSection } from "./settings-section";

/** Categories section of the settings dialog: create, rename, recolour and delete categories. */
export function CategoriesSection() {
  return (
    <SettingsSection title="Categories">
      <CategoryManager />
    </SettingsSection>
  );
}
