import { shareStrings } from "./strings";

const startOfLocalDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * Sisa hari kalender (zona waktu perangkat) sampai akses habis: 0 berarti habis hari ini.
 * Dihitung per tanggal, bukan per 24 jam, supaya "berakhir dalam 7 hari" tetap 7 sepanjang
 * hari password dimasukkan dan berubah menjadi 6 keesokan harinya.
 */
export function remainingAccessDays(expiresAt: Date, now: Date): number {
  const days = Math.round((startOfLocalDay(expiresAt) - startOfLocalDay(now)) / 86_400_000);
  return Math.max(0, days);
}

/** "Akses di perangkat ini berakhir dalam N hari" atau "... berakhir hari ini". */
export function accessRemainingText(expiresAt: Date, now: Date): string {
  const days = remainingAccessDays(expiresAt, now);
  return days === 0 ? shareStrings.accessEndsToday : shareStrings.accessEndsIn(days);
}

const exactFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Waktu habisnya akses secara persis, untuk keterangan tambahan. */
export function accessExactText(expiresAt: Date): string {
  return shareStrings.accessEndsAt(exactFormat.format(expiresAt));
}
