import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { type FormEvent, useId, useMemo, useState } from "react";
import { toast } from "sonner";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/errors";
import { ADD_EMAILS_MAX, splitEmails } from "./parse";
import {
  type AccessEntry,
  accessListQueryKey,
  accessListQueryOptions,
  addAllowedEmails,
  removeAllowedEmail,
} from "./queries";
import { accessStrings } from "./strings";

/** Daftar baru ditampilkan kotak pencari jika akunnya lebih dari ini. */
const FILTER_THRESHOLD = 8;

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const frame = "mx-auto flex w-full max-w-(--content-max-width) flex-col gap-8 px-6 py-16";

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK") return accessStrings.errors.network;
    if (error.code === "CANNOT_REMOVE_OWNER" || error.code === "CANNOT_REMOVE_SELF") {
      return accessStrings.errors.cannotRemoveOwner;
    }
  }
  return fallback;
}

function AddEmailsForm() {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  const [empty, setEmpty] = useState(false);
  const fieldId = useId();
  const hintId = useId();
  const add = useMutation({
    mutationFn: (emails: string[]) => addAllowedEmails(emails),
    onSuccess: (result) => {
      setInvalid(result.invalid);
      // Masukan yang bukan email dibiarkan di kotak supaya bisa diperbaiki.
      setText(result.invalid.join("\n"));
      if (result.added.length > 0) toast(accessStrings.added(result.added.length));
      if (result.alreadyListed.length > 0) {
        toast(accessStrings.alreadyListed(result.alreadyListed.length));
      }
      void queryClient.invalidateQueries({ queryKey: accessListQueryKey });
    },
    onError: (error) => toast.error(errorMessage(error, accessStrings.errors.add)),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const emails = splitEmails(text).slice(0, ADD_EMAILS_MAX);
    setEmpty(emails.length === 0);
    if (emails.length === 0 || add.isPending) return;
    add.mutate(emails);
  }

  const problem = empty
    ? accessStrings.nothingToAdd
    : invalid.length > 0
      ? accessStrings.invalid(invalid.join(", "))
      : null;

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="font-medium text-sm">
        {accessStrings.addLabel}
      </label>
      <Textarea
        id={fieldId}
        rows={3}
        value={text}
        placeholder={accessStrings.addPlaceholder}
        aria-describedby={hintId}
        aria-invalid={problem ? true : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setEmpty(false);
        }}
      />
      <p
        id={hintId}
        role={problem ? "alert" : undefined}
        className={problem ? "text-destructive text-xs" : "text-muted-foreground text-xs"}
      >
        {problem ?? accessStrings.addHint}
      </p>
      <Button type="submit" className="w-fit" disabled={add.isPending}>
        {accessStrings.addButton}
      </Button>
    </form>
  );
}

function AccessRow({ entry, onRemove }: { entry: AccessEntry; onRemove: (email: string) => void }) {
  const details = [
    entry.lastSignInAt
      ? accessStrings.lastSignIn(dateFormat.format(new Date(entry.lastSignInAt)))
      : accessStrings.neverSignedIn,
    entry.addedByName ? accessStrings.addedBy(entry.addedByName) : null,
  ].filter(Boolean);

  return (
    <li data-access-email={entry.email} className="flex min-h-14 items-center gap-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-sm">{entry.email}</span>
          {entry.owner ? (
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-medium text-xs">
              {accessStrings.owner}
            </span>
          ) : null}
        </div>
        <span className="truncate text-muted-foreground text-xs">
          {[entry.name, ...details].filter(Boolean).join(" · ")}
        </span>
      </div>
      {entry.owner ? null : (
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={accessStrings.removeLabel(entry.email)}
                title={accessStrings.remove}
              />
            }
          >
            <Trash2 aria-hidden="true" />
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{accessStrings.removeTitle}</AlertDialogTitle>
              <AlertDialogDescription>
                {accessStrings.removeBody(entry.email)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" />}>
                {accessStrings.cancel}
              </AlertDialogClose>
              <AlertDialogClose
                render={<Button variant="destructive" />}
                onClick={() => onRemove(entry.email)}
              >
                {accessStrings.remove}
              </AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}

function AccessList() {
  const queryClient = useQueryClient();
  const list = useQuery(accessListQueryOptions);
  const [filter, setFilter] = useState("");
  const filterId = useId();

  // Hapus langsung terlihat; jika server menolak, barisnya kembali dan user diberi tahu.
  const remove = useMutation({
    mutationFn: (email: string) => removeAllowedEmail(email),
    onMutate: async (email) => {
      await queryClient.cancelQueries({ queryKey: accessListQueryKey });
      const previous = queryClient.getQueryData<AccessEntry[]>(accessListQueryKey);
      queryClient.setQueryData<AccessEntry[]>(accessListQueryKey, (entries) =>
        entries?.filter((entry) => entry.email !== email),
      );
      return { previous };
    },
    onSuccess: (_result, email) => toast(accessStrings.removed(email)),
    onError: (error, _email, context) => {
      if (context?.previous) queryClient.setQueryData(accessListQueryKey, context.previous);
      toast.error(errorMessage(error, accessStrings.errors.remove));
    },
  });

  const entries = list.data ?? [];
  const query = filter.trim().toLowerCase();
  const shown = useMemo(
    () =>
      query
        ? entries.filter(
            (entry) =>
              entry.email.includes(query) || (entry.name ?? "").toLowerCase().includes(query),
          )
        : entries,
    [entries, query],
  );

  if (list.isPending) {
    return <div className="h-32" role="status" aria-label={accessStrings.loading} />;
  }
  if (list.isError) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted-foreground">{accessStrings.loadFailed}</p>
        <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
          {accessStrings.retry}
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby="access-list-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="access-list-title" className="font-medium text-muted-foreground text-xs">
          {accessStrings.count(entries.length)}
        </h2>
        {entries.length > FILTER_THRESHOLD ? (
          <div className="w-full sm:w-64">
            <label htmlFor={filterId} className="sr-only">
              {accessStrings.filterLabel}
            </label>
            <Input
              id={filterId}
              type="search"
              value={filter}
              placeholder={accessStrings.filterLabel}
              onChange={(event) => setFilter(event.target.value)}
              className="h-8"
            />
          </div>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <p className="py-4 text-muted-foreground text-sm">{accessStrings.filterEmpty}</p>
      ) : (
        <ul className="flex flex-col divide-y border-y">
          {shown.map((entry) => (
            <AccessRow key={entry.email} entry={entry} onRemove={(email) => remove.mutate(email)} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Halaman "Kelola akses": daftar email yang boleh masuk. Khusus pemilik workspace. */
export function AccessPage({ isOwner }: { isOwner: boolean }) {
  if (!isOwner) {
    return (
      <div className={frame}>
        <h1 className="font-bold text-2xl tracking-tight">{accessStrings.title}</h1>
        <p className="text-muted-foreground">{accessStrings.ownerOnly}</p>
        <Link to="/" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
          {accessStrings.backToHome}
        </Link>
      </div>
    );
  }

  return (
    <div className={frame}>
      <div className="flex flex-col gap-2">
        <h1 className="font-bold text-4xl tracking-tight">{accessStrings.title}</h1>
        <p className="text-muted-foreground">{accessStrings.description}</p>
      </div>
      <AddEmailsForm />
      <AccessList />
    </div>
  );
}
