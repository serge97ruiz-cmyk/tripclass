import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center py-24 text-center">
      <p className="text-sm font-semibold text-accent-600">404</p>
      <h1 className="mt-2 text-3xl font-bold">No encontramos esta página</h1>
      <p className="mt-2 text-muted">Puede que el viaje ya no esté publicado o que la dirección sea incorrecta.</p>
      <Link href="/viajes" className={buttonVariants({ variant: "primary", className: "mt-6" })}>Ver el catálogo</Link>
    </div>
  );
}
