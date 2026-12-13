"use server";

import { getRepository } from "@/lib/data";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/services/action-state";
import { formDataToObject, submitInquiry } from "@/lib/services/inquiries";

export async function submitInquiryAction(_prev: ActionState<{ id: string }>, formData: FormData): Promise<ActionState<{ id: string }>> {
  const raw = formDataToObject(formData);
  if (!rateLimit(await clientKey("inquiry"), 5, 10 * 60 * 1000)) {
    return { status: "error", message: "Has enviado varias solicitudes seguidas. Espera unos minutos e inténtalo de nuevo." };
  }
  return submitInquiry(raw, await getRepository());
}
