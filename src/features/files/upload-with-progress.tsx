import { toast } from "sonner";
import { fileStrings } from "./strings";
import { type UploadedFile, uploadErrorMessage, uploadFile } from "./upload";

/** Jeda terpendek antar-pembaruan toast, supaya unggahan cepat tidak merender berkali-kali. */
const PROGRESS_INTERVAL_MS = 100;

let counter = 0;

function UploadProgress({ fraction }: { fraction: number }) {
  const percent = Math.round(fraction * 100);
  return (
    <span className="mt-1.5 flex items-center gap-2">
      <span
        role="progressbar"
        aria-label={fileStrings.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="block h-1 flex-1 overflow-hidden rounded-full bg-muted"
      >
        {/* Lebar batang diatur lewat transform; ungu brand dipakai sebagai aksen progress. */}
        <span
          className="block h-full w-full origin-left bg-brand transition-transform duration-120 ease-snappy"
          style={{ transform: `scaleX(${fraction})` }}
        />
      </span>
      <span className="w-9 text-right text-muted-foreground text-xs tabular-nums">
        {fileStrings.progress(percent)}
      </span>
    </span>
  );
}

/**
 * Mengunggah berkas sambil menampilkan kemajuannya di toast. Toast hilang sendiri saat
 * selesai; jika gagal, diganti pesan error dan error-nya dilempar lagi ke pemanggil.
 */
export async function uploadWithProgress(
  file: File,
  options: { pageId: string; maxBytes?: number },
): Promise<UploadedFile> {
  counter += 1;
  const id = `upload-${counter}`;
  const title = fileStrings.uploading(file.name || "berkas");
  let lastShown = 0;

  const show = (fraction: number) =>
    toast.loading(title, { id, description: <UploadProgress fraction={fraction} /> });

  show(0);
  try {
    const uploaded = await uploadFile(file, {
      ...options,
      onProgress: (fraction) => {
        const now = Date.now();
        if (fraction < 1 && now - lastShown < PROGRESS_INTERVAL_MS) return;
        lastShown = now;
        show(fraction);
      },
    });
    toast.dismiss(id);
    return uploaded;
  } catch (error) {
    toast.error(uploadErrorMessage(error), { id, description: undefined });
    throw error;
  }
}
