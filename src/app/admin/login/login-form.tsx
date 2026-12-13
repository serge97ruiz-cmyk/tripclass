"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { loginAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, fieldA11y } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/misc";
import type { ActionState } from "@/lib/services/action-state";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(loginAction, { status: "idle" });
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.status === "error" && <Alert variant="error" title={state.message} />}
      <Field id="email" label="Email" error={errors.email}>
        <Input {...fieldA11y("email", errors.email)} name="email" type="email" autoComplete="username" required />
      </Field>
      <Field id="password" label="Contraseña" error={errors.password}>
        <Input {...fieldA11y("password", errors.password)} name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden />} Entrar
      </Button>
    </form>
  );
}
