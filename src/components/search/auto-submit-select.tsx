"use client";

import type { SelectHTMLAttributes } from "react";
import { Select } from "@/components/ui/form-controls";

/** Select that submits its form on change (the form still has a submit button for no-JS). */
export function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <Select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
