"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plane, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/layout-bits";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { DocumentStatusChip, FileLink } from "@/components/team/documents-panel";
import { UsagePill } from "@/components/team/usage-pill";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import { addDaysOnly, formatDate } from "@/lib/dates";
import { VISA_ENTRY_LABELS } from "@/lib/constants";
import type { EmployeeVisaRow } from "@/lib/types";

export function VisasPanel({
  employeeId,
  visas,
  canEdit,
  isAdmin,
}: {
  employeeId: string;
  visas: EmployeeVisaRow[];
  canEdit: boolean;
  isAdmin: boolean;
}) {
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const [editing, setEditing] = React.useState<EmployeeVisaRow | "new" | null>(null);
  const [removing, setRemoving] = React.useState<EmployeeVisaRow | null>(null);
  const hasTypes = (lookups?.visaTypes ?? []).some((type) => type.isActive);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.employee(employeeId) });
    queryClient.invalidateQueries({ queryKey: ["visas-expiring"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/visas/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Visa removed.");
      setRemoving(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn't remove the visa."),
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Visas</CardTitle>
            <CardDescription>
              Every visa this person holds. Each visa type sets how early CrewFlow warns before it runs out.
            </CardDescription>
          </div>
          {canEdit && hasTypes ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-3.5 w-3.5" /> Add visa
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {visas.length === 0 ? (
            <EmptyState
              compact
              icon={<Plane />}
              title="No visas recorded"
              description={
                !hasTypes
                  ? isAdmin
                    ? "Add your visa types first in Administration → Crew setup, then record visas here."
                    : "An administrator needs to add visa types before visas can be recorded."
                  : canEdit
                    ? "Add each visa with its dates so CrewFlow can warn you before it expires."
                    : undefined
              }
            />
          ) : (
            <div className="flex flex-col divide-y divide-slate-100">
              {visas.map((visa) => (
                <div key={visa.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium text-slate-800">{visa.visaTypeName}</span>
                      <DocumentStatusChip
                        status={visa.status}
                        days={visa.daysToExpiry}
                        reEntry={visa.dueKind === "re_entry"}
                      />
                      {visa.usage ? <UsagePill usage={visa.usage} /> : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-slate-500">
                      {visa.country ? <span>{visa.country}</span> : null}
                      <span>{VISA_ENTRY_LABELS[visa.entries]}</span>
                      {visa.maxStayDays ? <span>max {visa.maxStayDays} days per stay</span> : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-slate-500">
                      {visa.issuedOn ? <span>Issued {formatDate(visa.issuedOn)}</span> : null}
                      {visa.expiresOn ? <span>Expires {formatDate(visa.expiresOn)}</span> : <span>No expiry date</span>}
                      {visa.reEntryExpiresOn ? <span>Re-entry by {formatDate(visa.reEntryExpiresOn)}</span> : null}
                      <FileLink link={visa.link} hidden={visa.linkHidden} />
                    </div>
                    {visa.notes ? <div className="mt-0.5 text-[11px] text-slate-500">{visa.notes}</div> : null}
                  </div>
                  {canEdit ? (
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon-sm" onClick={() => setEditing(visa)} aria-label={`Edit ${visa.visaTypeName}`}>
                        <Pencil className="h-3.5 w-3.5 text-slate-400" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setRemoving(visa)}
                        aria-label={`Remove ${visa.visaTypeName}`}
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

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add visa" : "Edit visa"}</DialogTitle>
            <DialogDescription>Only the dates and a OneDrive link are kept, never the visa number or file.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editing !== null ? (
              <VisaForm
                employeeId={employeeId}
                visa={editing === "new" ? undefined : editing}
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  toast.success(editing === "new" ? "Visa added." : "Visa updated.");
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
        title="Remove this visa?"
        description={removing ? `${removing.visaTypeName} will be removed from this profile. The change is kept in the activity log.` : undefined}
        confirmLabel="Remove visa"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}

function VisaForm({
  employeeId,
  visa,
  onSaved,
  onCancel,
}: {
  employeeId: string;
  visa?: EmployeeVisaRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { data: lookups } = useLookups();
  const [form, setForm] = React.useState({
    visaTypeId: visa?.visaTypeId ?? "",
    issuedOn: visa?.issuedOn ?? "",
    expiresOn: visa?.expiresOn ?? "",
    reEntryExpiresOn: visa?.reEntryExpiresOn ?? "",
    // A hidden link can't be shown back; leave it blank so it is kept unless replaced.
    link: visa && !visa.linkHidden ? (visa.link ?? "") : "",
    notes: visa?.notes ?? "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const types = (lookups?.visaTypes ?? []).filter((type) => type.isActive || type.id === visa?.visaTypeId);
  const chosen = types.find((type) => type.id === form.visaTypeId);
  const suggestedExpiry =
    !form.expiresOn && form.issuedOn && chosen?.validityDays ? addDaysOnly(form.issuedOn, chosen.validityDays - 1) : null;

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        visaTypeId: form.visaTypeId,
        issuedOn: form.issuedOn || null,
        expiresOn: form.expiresOn || null,
        reEntryExpiresOn: form.reEntryExpiresOn || null,
        notes: form.notes || null,
      };
      if (!visa?.linkHidden || form.link) payload.link = form.link.trim() || null;
      return visa
        ? apiFetch(`/api/visas/${visa.id}`, { method: "PATCH", body: payload })
        : apiFetch(`/api/employees/${employeeId}/visas`, { method: "POST", body: payload });
    },
    onSuccess: onSaved,
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) {
          setFieldErrors(Object.fromEntries(caught.details.filter((d) => d.path).map((d) => [d.path!, d.message])));
        }
      } else setError("Couldn't save this visa.");
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setFieldErrors({});
        if (!form.visaTypeId) return setFieldErrors({ visaTypeId: "Choose a visa type." });
        save.mutate();
      }}
    >
      <FormError message={error} />
      <Field label="Visa type" required error={fieldErrors.visaTypeId}>
        <Select value={form.visaTypeId} onChange={(event) => set("visaTypeId", event.target.value)} autoFocus>
          <option value="">Select visa type</option>
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
              {type.country ? ` · ${type.country}` : ""}
            </option>
          ))}
        </Select>
      </Field>
      <FormGrid>
        <Field label="Issued on" error={fieldErrors.issuedOn}>
          <Input type="date" value={form.issuedOn} onChange={(event) => set("issuedOn", event.target.value)} />
        </Field>
        <Field
          label="Expires on"
          error={fieldErrors.expiresOn}
          hint={
            suggestedExpiry
              ? `Leave blank to use ${formatDate(suggestedExpiry)} (${chosen?.validityDays} days from issue).`
              : undefined
          }
        >
          <Input type="date" value={form.expiresOn} onChange={(event) => set("expiresOn", event.target.value)} />
        </Field>
        <Field
          label="Re-entry by"
          error={fieldErrors.reEntryExpiresOn}
          hint="Optional. For visas that lapse if the person stays abroad past this date."
        >
          <Input
            type="date"
            value={form.reEntryExpiresOn}
            onChange={(event) => set("reEntryExpiresOn", event.target.value)}
          />
        </Field>
        <Field
          label="OneDrive link"
          error={fieldErrors.link}
          hint={visa?.linkHidden ? "Hidden for your role. Leave blank to keep it." : "Share link to the visa scan."}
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
      </FormGrid>
      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
      </Field>
      <FormActions onCancel={onCancel} pending={save.isPending} submitLabel={visa ? "Save changes" : "Add visa"} />
    </form>
  );
}
