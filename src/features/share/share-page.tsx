import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Lock } from "lucide-react";
import { type FormEvent, lazy, Suspense, useCallback, useEffect, useId, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { commonStrings } from "@/components/strings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EditorBoundary } from "@/features/editor/lazy-editor";
import { resolveSharedFileUrl } from "@/features/files/file-url";
import { ApiError } from "@/lib/api/errors";
import { accessExactText, accessRemainingText } from "./access-time";
import {
  type ShareState,
  type ShareView,
  shareViewQueryKey,
  shareViewQueryOptions,
  unlockShare,
} from "./queries";
import { shareStrings } from "./strings";

const loadViewer = () => import("./share-viewer");
const ShareViewer = lazy(loadViewer);

const headMetaUsers = new Map<string, { count: number; created: boolean; previous: string }>();

/**
 * Memastikan sebuah meta tag berisi `content` selama halaman link view terbuka, lalu
 * mengembalikannya seperti semula. Tag yang sudah ada (misalnya `robots` di index.html)
 * dipakai ulang, dan pemasangan ganda (React StrictMode) tetap menghasilkan satu tag.
 */
function useHeadMeta(name: string, content: string) {
  useEffect(() => {
    let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    let usage = headMetaUsers.get(name);
    if (!usage) {
      usage = { count: 0, created: !meta, previous: meta?.content ?? "" };
      headMetaUsers.set(name, usage);
    }
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = name;
      document.head.append(meta);
    }
    meta.content = content;
    usage.count += 1;
    const tag = meta;
    const current = usage;
    return () => {
      current.count -= 1;
      if (current.count > 0) return;
      headMetaUsers.delete(name);
      if (current.created) tag.remove();
      else tag.content = current.previous;
    };
  }, [name, content]);
}
/** Waktu sekarang yang diperbarui berkala, untuk teks sisa hari. */
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function Frame({ children, header }: { children: React.ReactNode; header?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-(--topbar-height) shrink-0 items-center justify-between gap-3 border-b px-4">
        <BrandLogo className="min-w-0" />
        {header}
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}

function Notice({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="font-bold text-2xl tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return shareStrings.unlockFailed;
  if (error.code === "SHARE_WRONG_PASSWORD") return shareStrings.wrongPassword;
  if (error.code === "RATE_LIMITED") {
    const seconds = Number(error.details.retryAfterSeconds);
    return shareStrings.rateLimited(
      Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds / 60)) : 15,
    );
  }
  return shareStrings.unlockFailed;
}

function PasswordForm({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const unlock = useMutation({
    mutationFn: (value: string) => unlockShare(token, value),
    onSuccess: (state) => queryClient.setQueryData(shareViewQueryKey(token), state),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || unlock.isPending) return;
    unlock.mutate(password);
  }

  const error = unlock.isError ? errorMessage(unlock.error) : null;

  return (
    <Notice title={shareStrings.lockedTitle} body={shareStrings.lockedBody}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor={inputId} className="sr-only">
          {shareStrings.passwordLabel}
        </label>
        <div className="relative">
          <Lock
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={inputId}
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            autoFocus
            value={password}
            placeholder={shareStrings.passwordLabel}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => setPassword(event.target.value)}
            className="pr-10 pl-9"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={visible ? shareStrings.hidePassword : shareStrings.showPassword}
            aria-pressed={visible}
            onClick={() => setVisible((value) => !value)}
            className="absolute top-1/2 right-1 -translate-y-1/2"
          >
            {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={!password || unlock.isPending}>
          {shareStrings.unlock}
        </Button>
      </form>
    </Notice>
  );
}

function OpenPage({ token, view }: { token: string; view: ShareView }) {
  const queryClient = useQueryClient();
  const now = useNow(60_000);
  const expiresAtMs = Date.parse(view.accessExpiresAt);
  const expiresAt = new Date(expiresAtMs);
  const title = view.page.title || shareStrings.untitled;

  // Akses dicabut, password diganti, atau habis: periksa ulang keadaan link. Stabil antar
  // render, karena sesi isi halaman dibuat ulang setiap fungsi ini berubah.
  const recheck = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: shareViewQueryKey(token) });
  }, [queryClient, token]);

  // Saat 7 hari habis, halaman kembali ke form password tanpa perlu dimuat ulang.
  useEffect(() => {
    const remaining = expiresAtMs - Date.now();
    const timer = setTimeout(recheck, Math.min(Math.max(0, remaining) + 500, 2_147_000_000));
    return () => clearTimeout(timer);
  }, [expiresAtMs, recheck]);

  useEffect(() => {
    document.title = `${title} · ${commonStrings.appName}`;
  }, [title]);

  return (
    <Frame
      header={
        <div className="flex min-w-0 items-center gap-3 text-xs">
          <span
            data-share-remaining=""
            title={accessExactText(expiresAt)}
            className="truncate text-muted-foreground max-sm:hidden"
          >
            {accessRemainingText(expiresAt, now)}
          </span>
          <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-medium">
            {shareStrings.readOnly}
          </span>
        </div>
      }
    >
      <article className="flex flex-col">
        {view.page.coverUrl ? (
          <div className="h-[30dvh] max-h-72 min-h-36 w-full bg-muted">
            <img
              src={resolveSharedFileUrl(view.page.coverUrl, token)}
              alt=""
              data-page-cover=""
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          </div>
        ) : null}
        <div className="mx-auto flex w-full max-w-[calc(var(--content-max-width)+3rem)] flex-col gap-3 px-6 pt-12 pb-24 md:max-w-[calc(var(--content-max-width)+7rem)] md:px-14">
          {/* Di layar sempit sisa hari tidak muat di header; tampil di sini. */}
          <p className="text-muted-foreground text-xs sm:hidden">
            {accessRemainingText(expiresAt, now)}
          </p>
          {view.page.icon ? (
            <span aria-hidden="true" className="text-5xl leading-none">
              {view.page.icon}
            </span>
          ) : null}
          <h1
            className={`font-bold text-4xl tracking-tight ${view.page.title ? "" : "text-muted-foreground/60"}`}
          >
            {title}
          </h1>
          <EditorBoundary>
            <Suspense
              fallback={
                <div className="min-h-40" role="status" aria-label={shareStrings.contentLoading} />
              }
            >
              <ShareViewer
                shareToken={token}
                documentName={view.documentName}
                onAccessLost={recheck}
              />
            </Suspense>
          </EditorBoundary>
        </div>
      </article>
    </Frame>
  );
}

/**
 * Halaman link view (`/s/<token>`) untuk orang tanpa akun: form password, isi halaman
 * hanya-baca, atau pemberitahuan bahwa link tidak tersedia.
 */
export function SharePage({ token }: { token: string }) {
  const query = useQuery(shareViewQueryOptions(token));
  // Halaman link view tidak boleh diindeks mesin pencari, dan alamatnya (yang memuat token)
  // tidak boleh terbawa sebagai Referer ke situs lain.
  useHeadMeta("robots", "noindex, nofollow");
  useHeadMeta("referrer", "no-referrer");

  const state: ShareState | undefined = query.data;
  const open = state?.status === "open";

  // Isi halaman disiapkan selagi menunggu jawaban server.
  useEffect(() => {
    void loadViewer().catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) document.title = `${shareStrings.documentTitleLocked} · ${commonStrings.appName}`;
    return () => {
      document.title = commonStrings.appName;
    };
  }, [open]);

  if (!state && query.isPending) {
    return (
      <Frame>
        <div role="status" aria-label={shareStrings.contentLoading} className="flex-1" />
      </Frame>
    );
  }
  // Pemeriksaan ulang yang gagal karena jaringan tidak menutup halaman yang sedang dibaca:
  // keadaan terakhir yang diketahui tetap dipakai.
  if (!state) {
    return (
      <Frame>
        <Notice title={commonStrings.errorTitle} body={shareStrings.loadError}>
          <Button variant="outline" className="w-fit" onClick={() => void query.refetch()}>
            {commonStrings.retry}
          </Button>
        </Notice>
      </Frame>
    );
  }
  if (state.status === "missing") {
    return (
      <Frame>
        <Notice title={shareStrings.missingTitle} body={shareStrings.missingBody} />
      </Frame>
    );
  }
  if (state.status === "locked") {
    return (
      <Frame>
        <PasswordForm token={token} />
      </Frame>
    );
  }
  return <OpenPage token={token} view={state.view} />;
}
