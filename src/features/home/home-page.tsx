import { homeStrings } from "./strings";

// Beranda sementara di dalam app shell. Fase 2 menggantinya dengan daftar halaman.
export function HomePage({ userName }: { userName: string }) {
  const firstName = userName.trim().split(/\s+/)[0] || userName;
  return (
    <div className="mx-auto flex w-full max-w-(--content-max-width) flex-col gap-2 px-6 py-16">
      <h1 className="font-bold text-4xl tracking-tight">{homeStrings.greeting(firstName)}</h1>
      <p className="text-muted-foreground">{homeStrings.body}</p>
    </div>
  );
}
