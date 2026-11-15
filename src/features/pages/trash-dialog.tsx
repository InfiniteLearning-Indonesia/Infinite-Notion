import { useQuery } from "@tanstack/react-query";
import { Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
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
import { PageIcon } from "@/features/sidebar/page-row";
import { trashQueryOptions } from "./queries";
import { pageStrings, TRASH_RETENTION_DAYS } from "./strings";
import type { TrashedPage } from "./types";
import { type PageActions, usePageActions } from "./use-page-actions";

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function TrashItem({ page, actions }: { page: TrashedPage; actions: PageActions }) {
  const title = page.title || pageStrings.untitled;
  return (
    <li className="flex items-center gap-2 rounded-md py-1 pr-1 pl-2 hover:bg-muted">
      <PageIcon page={page} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{title}</span>
        <span className="text-muted-foreground text-xs">
          {pageStrings.deletedOn(dateFormat.format(new Date(page.deletedAt)))}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`${pageStrings.restore}: ${title}`}
        title={pageStrings.restore}
        onClick={() => actions.restore(page.id)}
      >
        <Undo2 aria-hidden="true" />
      </Button>
      {/* Hapus permanen tidak bisa diurungkan, jadi selalu minta konfirmasi. */}
      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${pageStrings.deletePermanently}: ${title}`}
              title={pageStrings.deletePermanently}
            />
          }
        >
          <Trash2 aria-hidden="true" />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pageStrings.confirmDeleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{pageStrings.confirmDeleteBody(title)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              {pageStrings.cancel}
            </AlertDialogClose>
            <AlertDialogClose
              render={<Button variant="destructive" />}
              onClick={() => actions.deletePermanently(page.id)}
            >
              {pageStrings.deletePermanently}
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function TrashList() {
  const { data, isPending, isError, refetch } = useQuery(trashQueryOptions);
  const actions = usePageActions();

  if (isPending) return <div className="h-16" role="status" aria-label={pageStrings.trashTitle} />;
  if (isError) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted-foreground">{pageStrings.trashLoadFailed}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {pageStrings.retry}
        </Button>
      </div>
    );
  }
  if (data.length === 0) {
    return <p className="py-4 text-center text-muted-foreground">{pageStrings.trashEmpty}</p>;
  }
  return (
    <ul className="-mx-2 flex max-h-80 flex-col gap-0.5 overflow-y-auto">
      {data.map((page) => (
        <TrashItem key={page.id} page={page} actions={actions} />
      ))}
    </ul>
  );
}

/** Tombol "Sampah" di kaki sidebar beserta dialog isinya. */
export function TrashDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="flex h-(--row-height) w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none transition-colors duration-120 ease-snappy hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-sidebar-accent">
        <Trash2 aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{pageStrings.trash}</span>
      </DialogTrigger>
      <DialogContent closeLabel={commonStrings.close}>
        <DialogHeader>
          <DialogTitle>{pageStrings.trashTitle}</DialogTitle>
          <DialogDescription>
            {pageStrings.trashDescription(TRASH_RETENTION_DAYS)}
          </DialogDescription>
        </DialogHeader>
        {/* Isinya baru diambil saat dialog dibuka. */}
        {open ? <TrashList /> : null}
      </DialogContent>
    </Dialog>
  );
}
