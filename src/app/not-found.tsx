import Link from "next/link";

export const metadata = {
  title: "Página no encontrada",
};

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-center text-foreground">
      <div className="flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-primary" aria-hidden />
        <span className="font-display text-sm font-medium tracking-[0.08em]">PAMPA</span>
      </div>
      <div className="space-y-2">
        <p className="font-display text-6xl font-semibold text-primary">404</p>
        <h1 className="text-xl font-semibold">No encontramos esta página</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Puede que el enlace esté mal escrito o que la página ya no exista.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Ir al inicio
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-sm border border-border px-4 text-sm font-medium hover:bg-secondary"
        >
          Ir a mi panel
        </Link>
      </div>
    </main>
  );
}
