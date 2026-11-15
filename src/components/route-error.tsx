import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { commonStrings } from "./strings";

/** Ditampilkan saat sebuah route gagal dimuat, misalnya server tidak terjangkau. */
export function RouteError() {
  const router = useRouter();
  return (
    <main className="mx-auto flex min-h-dvh max-w-(--content-max-width) flex-col justify-center gap-4 px-6">
      <h1 className="font-bold text-2xl tracking-tight">{commonStrings.errorTitle}</h1>
      <p className="text-muted-foreground">{commonStrings.errorBody}</p>
      <Button variant="outline" className="w-fit" onClick={() => router.invalidate()}>
        {commonStrings.retry}
      </Button>
    </main>
  );
}
