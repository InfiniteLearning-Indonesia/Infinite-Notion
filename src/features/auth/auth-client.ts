import { createAuthClient } from "better-auth/client";
import { env } from "@/lib/env";

// Endpoint Better Auth ada di <API>/api/auth/*. Cookie sesi ikut terkirim otomatis.
const authClient = createAuthClient({ baseURL: env.apiUrl });

/**
 * Memulai login Google. Jika berhasil, browser berpindah ke Google lalu kembali ke
 * `redirectPath`; jika Google atau gerbang domain menolak, kembali ke /login?error=<kode>.
 */
export async function signInWithGoogle(redirectPath: string): Promise<void> {
  const origin = window.location.origin;
  const { error } = await authClient.signIn.social({
    provider: "google",
    callbackURL: `${origin}${redirectPath}`,
    errorCallbackURL: `${origin}/login`,
  });
  if (error) throw new Error(error.message ?? "Gagal memulai login");
}

export async function signOut(): Promise<void> {
  const { error } = await authClient.signOut();
  if (error) throw new Error(error.message ?? "Gagal keluar");
}
