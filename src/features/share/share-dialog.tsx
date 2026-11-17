import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, EyeOff, Link2 } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { commonStrings } from "@/components/strings";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/errors";
import {
  revokeShareLink,
  SHARE_PASSWORD_MIN_LENGTH,
  type ShareLink,
  saveShareLink,
  shareStatusQueryKey,
  shareStatusQueryOptions,
  shareUrl,
} from "./queries";
import { shareStrings } from "./strings";

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function failureMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK") return shareStrings.errors.network;
    if (error.code === "PAGE_IN_TRASH") return shareStrings.errors.inTrash;
  }
  return shareStrings.errors.generic;
}

/** Kotak password dengan tombol tampil/sembunyi. */
function PasswordField({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const hintId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium text-sm">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={hintId}
          onChange={(event) => onChange(event.target.value)}
          className="pr-10"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={visible ? shareStrings.hidePassword : shareStrings.showPassword}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
          className="absolute top-1/2 right-1 -translate-y-1/2"
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
      <p
        id={hintId}
        className={invalid ? "text-destructive text-xs" : "text-muted-foreground text-xs"}
      >
        {invalid
          ? shareStrings.passwordTooShort(SHARE_PASSWORD_MIN_LENGTH)
          : shareStrings.passwordHint(SHARE_PASSWORD_MIN_LENGTH)}
      </p>
    </div>
  );
}

function useShareMutations(pageId: string) {
  const queryClient = useQueryClient();
  const setLink = (link: ShareLink | null) =>
    queryClient.setQueryData(shareStatusQueryKey(pageId), link);

  const save = useMutation({
    mutationFn: (body: { password?: string; regenerate?: boolean }) => saveShareLink(pageId, body),
    onSuccess: (link) => setLink(link),
    onError: (error) => toast.error(failureMessage(error)),
  });
  const revoke = useMutation({
    mutationFn: () => revokeShareLink(pageId),
    onSuccess: () => {
      setLink(null);
      toast(shareStrings.revoked);
    },
    onError: (error) => toast.error(failureMessage(error)),
  });
  return { save, revoke };
}

function CreateLinkForm({ pageId }: { pageId: string }) {
  const { save } = useShareMutations(pageId);
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const tooShort = password.length < SHARE_PASSWORD_MIN_LENGTH;

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (tooShort || save.isPending) return;
    save.mutate({ password }, { onSuccess: () => toast(shareStrings.created) });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <PasswordField
        label={shareStrings.passwordLabel}
        value={password}
        onChange={setPassword}
        invalid={touched && tooShort}
      />
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        <Link2 aria-hidden="true" data-icon="inline-start" />
        {shareStrings.create}
      </Button>
    </form>
  );
}

function ActiveLink({ pageId, link }: { pageId: string; link: ShareLink }) {
  const { save, revoke } = useShareMutations(pageId);
  const url = shareUrl(link.token);
  /**
   * Memilih seluruh alamat supaya mudah disalin, tetapi tetap menampilkan awalnya (host),
   * bukan ujung token: browser menggulir kolom ke akhir pilihan.
   */
  const selectFromStart = (input: HTMLInputElement) => {
    input.setSelectionRange(0, input.value.length, "backward");
    requestAnimationFrame(() => {
      input.scrollLeft = 0;
    });
  };
  const urlRef = useRef<HTMLInputElement>(null);
  const urlId = useId();
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const tooShort = password.length < SHARE_PASSWORD_MIN_LENGTH;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast(shareStrings.copied);
    } catch {
      if (urlRef.current) selectFromStart(urlRef.current);
      toast.error(shareStrings.copyFailed);
    }
  }

  function changePassword(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (tooShort || save.isPending) return;
    save.mutate(
      { password },
      {
        onSuccess: () => {
          setPassword("");
          setTouched(false);
          toast(shareStrings.passwordChanged);
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={urlId} className="font-medium text-sm">
          {shareStrings.linkLabel}
        </label>
        <div className="flex gap-2">
          <Input
            ref={urlRef}
            id={urlId}
            readOnly
            value={url}
            data-share-url=""
            onFocus={(event) => selectFromStart(event.target)}
            className="min-w-0 flex-1 font-mono text-xs"
          />
          <Button type="button" variant="outline" onClick={() => void copy()}>
            <Copy aria-hidden="true" data-icon="inline-start" />
            {shareStrings.copy}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          {shareStrings.sharedSince(dateFormat.format(new Date(link.createdAt)))}
        </p>
      </div>

      <form onSubmit={changePassword} className="flex flex-col gap-3 border-t pt-4">
        <PasswordField
          label={shareStrings.newPasswordLabel}
          value={password}
          onChange={setPassword}
          invalid={touched && tooShort}
        />
        <p className="text-muted-foreground text-xs">{shareStrings.changePasswordNote}</p>
        <Button type="submit" variant="outline" className="w-fit" disabled={save.isPending}>
          {shareStrings.changePassword}
        </Button>
      </form>

      <div className="flex flex-wrap gap-2 border-t pt-4">
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" disabled={save.isPending} />}>
            {shareStrings.regenerate}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{shareStrings.regenerateTitle}</AlertDialogTitle>
              <AlertDialogDescription>{shareStrings.regenerateBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" />}>
                {shareStrings.cancel}
              </AlertDialogClose>
              <AlertDialogClose
                render={<Button />}
                onClick={() =>
                  save.mutate(
                    { regenerate: true },
                    { onSuccess: () => toast(shareStrings.regenerated) },
                  )
                }
              >
                {shareStrings.regenerate}
              </AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" disabled={revoke.isPending} />}>
            {shareStrings.revoke}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{shareStrings.revokeTitle}</AlertDialogTitle>
              <AlertDialogDescription>{shareStrings.revokeBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" />}>
                {shareStrings.cancel}
              </AlertDialogClose>
              <AlertDialogClose
                render={<Button variant="destructive" />}
                onClick={() => revoke.mutate()}
              >
                {shareStrings.revoke}
              </AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

/**
 * Tombol "Bagikan" di topbar halaman, khusus pemilik workspace, beserta dialog pengelola
 * link view. Halaman yang sedang dibagikan diberi penanda pada tombolnya.
 */
export function ShareButton({ pageId }: { pageId: string }) {
  const status = useQuery(shareStatusQueryOptions(pageId));
  const active = Boolean(status.data);

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={active ? shareStrings.buttonActiveLabel : shareStrings.button}
            data-share-active={active ? "" : undefined}
          />
        }
      >
        {active ? (
          // Penanda halaman yang sedang dibagikan: titik ungu kecil sebagai aksen.
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-brand" />
        ) : null}
        {active ? shareStrings.buttonActive : shareStrings.button}
      </DialogTrigger>
      <DialogContent closeLabel={commonStrings.close} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{shareStrings.dialogTitle}</DialogTitle>
          <DialogDescription>
            {shareStrings.dialogDescription} {shareStrings.accessNote}
          </DialogDescription>
        </DialogHeader>
        {status.isPending ? (
          <div className="h-24" role="status" aria-label={shareStrings.loading} />
        ) : status.isError ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-muted-foreground">{shareStrings.loadFailed}</p>
            <Button variant="outline" size="sm" onClick={() => void status.refetch()}>
              {shareStrings.retry}
            </Button>
          </div>
        ) : status.data ? (
          <ActiveLink pageId={pageId} link={status.data} />
        ) : (
          <CreateLinkForm pageId={pageId} />
        )}
      </DialogContent>
    </Dialog>
  );
}
