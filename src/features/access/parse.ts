/** Batas jumlah email dalam satu kali tambah; sama dengan backend (`ADD_EMAILS_MAX`). */
export const ADD_EMAILS_MAX = 200;

/**
 * Memecah teks yang ditempel menjadi daftar email: dipisah koma, titik koma, spasi, atau
 * baris baru. Bentuk "Nama <email@contoh.id>" (salinan dari aplikasi email) diambil
 * alamatnya saja. Kosong dan duplikat dibuang; pemeriksaan bentuk email dilakukan server.
 */
export function splitEmails(text: string): string[] {
  const withoutNames = text.replace(/[^<>,;\n]*<([^<>]+)>/g, " $1 ");
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of withoutNames.split(/[\s,;]+/)) {
    const value = part.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}
