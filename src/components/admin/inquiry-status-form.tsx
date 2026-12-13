"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { updateInquiryAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form-controls";
import { INQUIRY_STATUSES, INQUIRY_STATUS_KEYS, type InquiryStatus } from "@/lib/domain/constants";
import type { ActionState } from "@/lib/services/action-state";

export function InquiryStatusForm({ id, status, notes }: { id: string; status: InquiryStatus; notes: string | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateInquiryAction, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <label className="block text-xs font-medium text-muted" htmlFor={`st-${id}`}>Estado</label>
      <Select id={`st-${id}`} name="status" defaultValue={status}>{INQUIRY_STATUS_KEYS.map((k) => <option key={k} value={k}>{INQUIRY_STATUSES[k]}</option>)}</Select>
      <label className="block text-xs font-medium text-muted" htmlFor={`nt-${id}`}>Notas internas</label>
      <Textarea id={`nt-${id}`} name="internal_notes" rows={2} maxLength={2000} defaultValue={notes ?? ""} className="min-h-16" />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />}Guardar</Button>
        {state.status !== "idle" && <span role="status" className={`text-xs ${state.status === "success" ? "text-success" : "text-danger"}`}>{state.message}</span>}
      </div>
    </form>
  );
}
