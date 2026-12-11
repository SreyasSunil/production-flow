"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, ExternalLink, IdCard, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/layout-bits";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS, IDENTITY_DOCUMENT_TYPES, NEW_DOCUMENT_TYPES } from "@/lib/constants";
import type { DocumentStatus, EmployeeDocumentRow } from "@/lib/types";
import { cn } from "@/lib/utils";

/** `reEntry` words the chip for a visa whose next deadline is its re-entry date, not its expiry. */
export function DocumentStatusChip({
  status,
  days,
  reEntry = false,
}: {
  status: DocumentStatus;
  days: number | null;
  reEntry?: boolean;
}) {
  const what = reEntry ? "Re-entry" : "Expires";
  const meta: Record<DocumentStatus, { label: string; className: string }> = {
    expired: {
      label: days !== null ? `${reEntry ? "Re-entry passed" : "Expired"} ${Math.abs(days)}d ago` : "Expired",
      className: "bg-rose-50 text-rose-700 ring-rose-200",
    },
    expiring: {
      label: days === 0 ? `${what} today` : `${what} in ${days}d`,
      className: "bg-amber-50 text-amber-700 ring-amber-200",
    },
    valid: { label: "Valid", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
    no_expiry: { label: "No expiry", className: "bg-slate-50 text-slate-500 ring-slate-200" },
  };
  const { label, className } = meta[status];
  return (
    <span
      className={cn(
        "whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Opens the scan in OneDrive. People without access to document links see why it's missing instead. */
export function FileLink({ link, hidden }: { link: string | null; hidden: boolean }) {
  if (link) {
    return (
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-300"
      >
        Open file <ExternalLink className="h-3 w-3" aria-hidden />
      </a>
    );
  }
  return <span>{hidden ? "File link hidden for your role" : "No file linked"}</span>;
}

export function documentName(document: Pick<EmployeeDocumentRow, "type" | "title">) {
  return document.title || DOCUMENT_TYPE_LABELS[document.type] || document.type;
}

export function DocumentsPanel({
  employeeId,
  documents,
  canEdit,
}: {
  employeeId: string;
  documents: EmployeeDocumentRow[];
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<EmployeeDocumentRow | "new" | null>(null);
  const [removing, setRemoving] = React.useState<EmployeeDocumentRow | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.employee(employeeId) });
    queryClient.invalidateQueries({ queryKey: ["documents-expiring"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/documents/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Document removed.");
      setRemoving(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to remove document."),
  });

  const identity = documents.filter((doc) => IDENTITY_DOCUMENT_TYPES.includes(doc.type));
  const licences = documents.filter((doc) => !IDENTITY_DOCUMENT_TYPES.includes(doc.type));

  const section = (title: string, description: string, icon: React.ReactNode, rows: EmployeeDocumentRow[]) => (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState compact icon={icon} title="Nothing recorded yet" />
        ) : (
          <div className="flex flex-col divide-y divide-slate-100">
            {rows.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-slate-800">{documentName(doc)}</span>
                    <DocumentStatusChip status={doc.status} days={doc.daysToExpiry} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    <FileLink link={doc.link} hidden={doc.linkHidden} />
                    {doc.expiresOn ? ` · expires ${formatDate(doc.expiresOn)}` : ""}
                    {doc.issuedOn ? ` · issued ${formatDate(doc.issuedOn)}` : ""}
                    {doc.notes ? ` · ${doc.notes}` : ""}
                  </div>
                </div>
                {canEdit ? (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => setEditing(doc)} aria-label="Edit document">
                      <Pencil className="h-3.5 w-3.5 text-slate-400" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setRemoving(doc)}
                      aria-label="Remove document"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-3.5 w-3.5" /> Add document
          </Button>
        </div>
      ) : null}
      {section(
        "ID & residency",
        "Emirates ID, passport and labour card. Visas have their own tab.",
        <IdCard />,
        identity,
      )}
      {section("Licences & certifications", "Driving licence, safety and trade certificates", <BadgeCheck />, licences)}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add document" : "Edit document"}</DialogTitle>
            <DialogDescription>Documents expiring within 60 days are flagged on the Team page.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editing !== null ? (
              <DocumentForm
                employeeId={employeeId}
                document={editing === "new" ? undefined : editing}
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  toast.success(editing === "new" ? "Document added." : "Document updated.");
                  setEditing(null);
                  refresh();
                }}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this document?"
        description={removing ? `${documentName(removing)} will be deleted from this profile.` : undefined}
        confirmLabel="Remove document"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}

function DocumentForm({
  employeeId,
  document,
  onSaved,
  onCancel,
}: {
  employeeId: string;
  document?: EmployeeDocumentRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = React.useState({
    type: document?.type ?? "emirates_id",
    title: document?.title ?? "",
    // A hidden link can't be shown back; leave it blank so it is kept unless replaced.
    link: document && !document.linkHidden ? (document.link ?? "") : "",
    issuedOn: document?.issuedOn ?? "",
    expiresOn: document?.expiresOn ?? "",
    notes: document?.notes ?? "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        type: form.type,
        title: form.title || null,
        issuedOn: form.issuedOn || null,
        expiresOn: form.expiresOn || null,
        notes: form.notes || null,
      };
      if (!document?.linkHidden || form.link) payload.link = form.link.trim() || null;
      return document
        ? apiFetch(`/api/documents/${document.id}`, { method: "PATCH", body: payload })
        : apiFetch(`/api/employees/${employeeId}/documents`, { method: "POST", body: payload });
    },
    onSuccess: onSaved,
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) {
          setFieldErrors(Object.fromEntries(caught.details.filter((d) => d.path).map((d) => [d.path!, d.message])));
        }
      } else setError("Unable to save this document.");
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setFieldErrors({});
        save.mutate();
      }}
    >
      <FormError message={error} />
      <FormGrid>
        <Field label="Type" required>
          <Select value={form.type} onChange={(event) => set("type", event.target.value)}>
            {/* Older "visa" documents can still be edited; new visas go on the Visas tab. */}
            {[...NEW_DOCUMENT_TYPES, ...(document?.type === "visa" ? ["visa"] : [])].map((type) => (
              <option key={type} value={type}>
                {DOCUMENT_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title" hint="Optional, e.g. “Employment visa” or “Rigging certificate”.">
          <Input value={form.title} onChange={(event) => set("title", event.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="OneDrive link"
            error={fieldErrors.link}
            hint={
              document?.linkHidden
                ? "Hidden for your role. Leave blank to keep it."
                : "Paste the share link to the scan. CrewFlow stores only the link, never the file or its number."
            }
          >
            <Input
              type="url"
              inputMode="url"
              placeholder="https://…sharepoint.com/…"
              value={form.link}
              onChange={(event) => set("link", event.target.value)}
              autoComplete="off"
            />
          </Field>
        </div>
        <Field label="Issued on" error={fieldErrors.issuedOn}>
          <Input type="date" value={form.issuedOn} onChange={(event) => set("issuedOn", event.target.value)} />
        </Field>
        <Field label="Expires on" error={fieldErrors.expiresOn}>
          <Input type="date" value={form.expiresOn} onChange={(event) => set("expiresOn", event.target.value)} />
        </Field>
      </FormGrid>
      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
      </Field>
      <FormActions onCancel={onCancel} pending={save.isPending} submitLabel={document ? "Save changes" : "Add document"} />
    </form>
  );
}

