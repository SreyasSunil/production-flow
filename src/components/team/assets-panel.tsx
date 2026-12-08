"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Laptop, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/layout-bits";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { formatDate, todayDateOnly } from "@/lib/dates";
import type { EmployeeAssetRow } from "@/lib/types";

export function AssetsPanel({
  employeeId,
  assets,
  canEdit,
}: {
  employeeId: string;
  assets: EmployeeAssetRow[];
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<EmployeeAssetRow | "new" | null>(null);
  const [removing, setRemoving] = React.useState<EmployeeAssetRow | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.employee(employeeId) });

  const markReturned = useMutation({
    mutationFn: (asset: EmployeeAssetRow) =>
      apiFetch(`/api/assets/${asset.id}`, { method: "PATCH", body: { returnedOn: todayDateOnly() } }),
    onSuccess: () => {
      toast.success("Marked as returned.");
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to update asset."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/assets/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Asset record removed.");
      setRemoving(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Unable to remove asset."),
  });

  const inHand = assets.filter((asset) => !asset.returnedOn);
  const returned = assets.filter((asset) => asset.returnedOn);

  const row = (asset: EmployeeAssetRow) => (
    <div key={asset.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
        <Laptop className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-medium text-slate-800">{asset.name}</span>
          {asset.assetTag ? <span className="font-mono text-[11px] text-slate-400">{asset.assetTag}</span> : null}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500">
          {asset.issuedOn ? `Issued ${formatDate(asset.issuedOn)}` : "Issue date not recorded"}
          {asset.returnedOn ? ` · returned ${formatDate(asset.returnedOn)}` : ""}
          {asset.condition ? ` · ${asset.condition}` : ""}
          {asset.notes ? ` · ${asset.notes}` : ""}
        </div>
      </div>
      {canEdit ? (
        <div className="flex shrink-0 items-center gap-1">
          {!asset.returnedOn ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => markReturned.mutate(asset)}
              disabled={markReturned.isPending}
            >
              <Undo2 className="h-3.5 w-3.5" /> Mark returned
            </Button>
          ) : null}
          <Button variant="ghost" size="icon-sm" onClick={() => setEditing(asset)} aria-label="Edit asset">
            <Pencil className="h-3.5 w-3.5 text-slate-400" />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setRemoving(asset)} aria-label="Remove asset">
            <Trash2 className="h-3.5 w-3.5 text-slate-400" />
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Company assets in hand</CardTitle>
            <CardDescription>
              {inHand.length} item{inHand.length === 1 ? "" : "s"} currently issued
            </CardDescription>
          </div>
          {canEdit ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-3.5 w-3.5" /> Issue asset
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {inHand.length === 0 ? (
            <EmptyState compact icon={<Laptop />} title="No company assets in hand" />
          ) : (
            <div className="flex flex-col divide-y divide-slate-100">{inHand.map(row)}</div>
          )}
        </CardContent>
      </Card>

      {returned.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Returned</CardTitle>
            <CardDescription>Previously issued items</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col divide-y divide-slate-100">{returned.map(row)}</div>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Issue company asset" : "Edit asset"}</DialogTitle>
            <DialogDescription>Laptops, phones, radios, vehicles, tools or anything else issued.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editing !== null ? (
              <AssetForm
                employeeId={employeeId}
                asset={editing === "new" ? undefined : editing}
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  toast.success(editing === "new" ? "Asset issued." : "Asset updated.");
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
        title="Remove this asset record?"
        description={
          removing
            ? `${removing.name} will be deleted from this profile. To record a hand-back instead, use “Mark returned”.`
            : undefined
        }
        confirmLabel="Remove record"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}

function AssetForm({
  employeeId,
  asset,
  onSaved,
  onCancel,
}: {
  employeeId: string;
  asset?: EmployeeAssetRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = React.useState({
    name: asset?.name ?? "",
    assetTag: asset?.assetTag ?? "",
    issuedOn: asset?.issuedOn ?? todayDateOnly(),
    returnedOn: asset?.returnedOn ?? "",
    condition: asset?.condition ?? "",
    notes: asset?.notes ?? "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name,
        assetTag: form.assetTag || null,
        issuedOn: form.issuedOn || null,
        returnedOn: form.returnedOn || null,
        condition: form.condition || null,
        notes: form.notes || null,
      };
      return asset
        ? apiFetch(`/api/assets/${asset.id}`, { method: "PATCH", body: payload })
        : apiFetch(`/api/employees/${employeeId}/assets`, { method: "POST", body: payload });
    },
    onSuccess: onSaved,
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) {
          setFieldErrors(Object.fromEntries(caught.details.filter((d) => d.path).map((d) => [d.path!, d.message])));
        }
      } else setError("Unable to save this asset.");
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
        <Field label="Item" required error={fieldErrors.name}>
          <Input value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="MacBook Pro 14”" />
        </Field>
        <Field label="Asset tag / serial">
          <Input value={form.assetTag} onChange={(event) => set("assetTag", event.target.value)} />
        </Field>
        <Field label="Issued on">
          <Input type="date" value={form.issuedOn} onChange={(event) => set("issuedOn", event.target.value)} />
        </Field>
        <Field label="Returned on" error={fieldErrors.returnedOn} hint="Leave blank while it is still in hand.">
          <Input type="date" value={form.returnedOn} onChange={(event) => set("returnedOn", event.target.value)} />
        </Field>
        <Field label="Condition">
          <Input value={form.condition} onChange={(event) => set("condition", event.target.value)} placeholder="Good" />
        </Field>
      </FormGrid>
      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
      </Field>
      <FormActions onCancel={onCancel} pending={save.isPending} submitLabel={asset ? "Save changes" : "Issue asset"} />
    </form>
  );
}
