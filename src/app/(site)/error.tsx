"use client";

import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-page max-w-xl py-24">
      <Alert variant="error" title="No hemos podido cargar esta página">
        Puede tratarse de un problema temporal de conexión con la base de datos. Inténtalo de nuevo en unos segundos.
      </Alert>
      <Button className="mt-6" onClick={reset}>Reintentar</Button>
    </div>
  );
}
