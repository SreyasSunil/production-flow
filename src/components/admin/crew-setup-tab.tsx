"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Building2, Layers, LayoutGrid, Pencil, Plane, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/layout-bits";
import { ColorField, FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { apiFetch, ApiError, queryKeys } from "@/lib/client";
import { CountrySelect } from "@/components/forms/country-select";
import { LEGEND_CATEGORIES, LEGEND_CATEGORY_LABELS, VISA_ENTRY_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { AdminPayload, BranchRow, CrewLevelRow, LegendCategory, LegendRow, VisaTypeRow } from "@/lib/types";

type Kind = "branch" | "level" | "visa-type" | "legend";
const ENDPOINT: Record<Kind, string> = { branch: "branches", level: "levels", "visa-type": "visa-types", legend: "legends" };
const NOUN: Record<Kind, string> = { branch: "branch", level: "level", "visa-type": "visa type", legend: "board code" };

type Editing =
  | { kind: "branch"; row?: BranchRow }
  | { kind: "level"; row?: CrewLevelRow }
  | { kind: "visa-type"; row?: VisaTypeRow }
  | { kind: "legend"; row?: LegendRow };

/**
 * Admin → Crew setup: the reference data crew records hang off. Branches and visa types that are
 * in use can only be switched off, so existing crew and history keep their meaning.
 */
export function CrewSetupTab({ data, editable }: { data: AdminPayload; editable: boolean }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [removing, setRemoving] = React.useState<{ kind: Kind; id: string; name: string; note: string } | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    queryClient.invalidateQueries({ queryKey: queryKeys.lookups });
    queryClient.invalidateQueries({ queryKey: ["employees"] });
  };

  const remove = useMutation({
    mutationFn: (target: NonNullable<typeof removing>) =>
      apiFetch(`/api/admin/${ENDPOINT[target.kind]}/${target.id}`, { method: "DELETE" }),
    onSuccess: (_result, target) => {
      toast.success(`${target.name} deleted.`);
      setRemoving(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn't delete it."),
  });

  const reorder = useMutation({
    mutationFn: ({ kind, orderedIds }: { kind: "levels" | "legends"; orderedIds: string[] }) =>
      apiFetch(`/api/admin/${kind}/order`, { method: "PUT", body: { orderedIds } }),
    onSuccess: (_result, { kind }) => {
      toast.success(kind === "levels" ? "Level order saved." : "Code order saved.");
      refresh();
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Couldn't save the new order.");
      refresh();
    },
  });

  function move(index: number, direction: -1 | 1, kind: "levels" | "legends" = "levels") {
    const ids = (kind === "levels" ? data.levels : data.legends).map((row) => row.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate({ kind, orderedIds: ids });
  }

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <SetupCard
        title="Branches"
        description="Offices or countries your crew work out of. Every crew member belongs to one."
        icon={<Building2 className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setEditing({ kind: "branch" })}
        empty="No branches yet. Add your main office first, then any other countries."
      >
        {data.branches.map((branch) => (
          <Row
            key={branch.id}
            color={branch.color}
            name={branch.name}
            meta={[branch.code, branch.country, `${branch.employeeCount} crew`].filter(Boolean).join(" · ")}
            off={!branch.isActive}
            editable={editable}
            onEdit={() => setEditing({ kind: "branch", row: branch })}
            onDelete={() =>
              setRemoving({
                kind: "branch",
                id: branch.id,
                name: branch.name,
                note: "Only branches with no crew can be deleted. To keep its history, switch it off instead.",
              })
            }
          />
        ))}
      </SetupCard>

      <SetupCard
        title="Hierarchy levels"
        description="Most senior at the top. Job titles sit on a level, so crew lists sort by seniority."
        icon={<Layers className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setEditing({ kind: "level" })}
        empty="No levels yet. Add them from most to least senior, e.g. Director, Head, Supervisor, Crew."
      >
        {data.levels.map((level, index) => (
          <Row
            key={level.id}
            color={level.color}
            name={`${index + 1}. ${level.name}`}
            meta={`${level.designationCount} job title${level.designationCount === 1 ? "" : "s"}${level.description ? ` · ${level.description}` : ""}`}
            editable={editable}
            onEdit={() => setEditing({ kind: "level", row: level })}
            onDelete={() =>
              setRemoving({
                kind: "level",
                id: level.id,
                name: level.name,
                note: "Job titles on this level keep their name but will have no level until you choose a new one.",
              })
            }
            extra={
              editable ? (
                <>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === 0 || reorder.isPending}
                    onClick={() => move(index, -1)}
                    aria-label={`Move ${level.name} up (more senior)`}
                  >
                    <ArrowUp className="h-3.5 w-3.5 text-slate-400" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === data.levels.length - 1 || reorder.isPending}
                    onClick={() => move(index, 1)}
                    aria-label={`Move ${level.name} down (less senior)`}
                  >
                    <ArrowDown className="h-3.5 w-3.5 text-slate-400" />
                  </Button>
                </>
              ) : null
            }
          />
        ))}
      </SetupCard>

      <SetupCard
        title="Visa types"
        description="Your visa rules. Each one sets how many days before expiry CrewFlow warns you."
        icon={<Plane className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setEditing({ kind: "visa-type" })}
        empty="No visa types yet. Add the visas your crew hold, e.g. “UAE residence” or “KSA work visit”."
      >
        {data.visaTypes.map((type) => (
          <Row
            key={type.id}
            name={type.name}
            meta={[
              type.country,
              VISA_ENTRY_LABELS[type.entries],
              type.validityDays ? `${type.validityDays} days valid` : null,
              type.allowedDays ? `${type.allowedDays} days in the country` : null,
              `warn ${type.alertDays} days before`,
              `${type.holderCount} held`,
            ]
              .filter(Boolean)
              .join(" · ")}
            off={!type.isActive}
            editable={editable}
            onEdit={() => setEditing({ kind: "visa-type", row: type })}
            onDelete={() =>
              setRemoving({
                kind: "visa-type",
                id: type.id,
                name: type.name,
                note: "Only visa types nobody holds can be deleted. Otherwise switch it off so it can't be picked again.",
              })
            }
          />
        ))}
      </SetupCard>

      <SetupCard
        className="xl:col-span-3"
        title="Board codes"
        description="The codes on the status board, like WH or OFF, and what each one counts as in the daily totals. Codes marked “Automatic” are filled in by CrewFlow from leave and trips."
        icon={<LayoutGrid className="h-4 w-4 text-slate-400" />}
        editable={editable}
        onAdd={() => setEditing({ kind: "legend" })}
        empty="No board codes yet. Add the codes your team uses, e.g. WH for warehouse days."
        grid
      >
        {data.legends.map((legend, index) => (
          <Row
            key={legend.id}
            color={legend.color}
            badge={legend.code}
            name={legend.name}
            meta={[
              LEGEND_CATEGORY_LABELS[legend.category],
              legend.systemKey ? "Automatic" : null,
              legend.useCount ? `used on ${legend.useCount} day${legend.useCount === 1 ? "" : "s"}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            off={!legend.isActive}
            editable={editable}
            onEdit={() => setEditing({ kind: "legend", row: legend })}
            onDelete={
              legend.systemKey
                ? undefined
                : () =>
                    setRemoving({
                      kind: "legend",
                      id: legend.id,
                      name: legend.code,
                      note: "Only codes that aren't on the board yet can be deleted. Otherwise switch it off so it can't be picked again.",
                    })
            }
            extra={
              editable ? (
                <>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === 0 || reorder.isPending}
                    onClick={() => move(index, -1, "legends")}
                    aria-label={`Move ${legend.code} up`}
                  >
                    <ArrowUp className="h-3.5 w-3.5 text-slate-400" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === data.legends.length - 1 || reorder.isPending}
                    onClick={() => move(index, 1, "legends")}
                    aria-label={`Move ${legend.code} down`}
                  >
                    <ArrowDown className="h-3.5 w-3.5 text-slate-400" />
                  </Button>
                </>
              ) : null
            }
          />
        ))}
      </SetupCard>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {editing?.row ? "Edit" : "Add"} {editing ? NOUN[editing.kind] : ""}
            </DialogTitle>
            <DialogDescription>Changes apply straight away across CrewFlow.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editing ? (
              <SetupForm
                key={`${editing.kind}-${editing.row?.id ?? "new"}`}
                editing={editing}
                onCancel={() => setEditing(null)}
                onSaved={(name) => {
                  toast.success(`${name} ${editing.row ? "updated" : "added"}.`);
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
        title={`Delete ${removing?.name ?? ""}?`}
        description={removing?.note}
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </div>
  );
}

function SetupCard({
  title,
  description,
  icon,
  editable,
  onAdd,
  empty,
  children,
  className,
  grid,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  editable: boolean;
  onAdd: () => void;
  empty: string;
  children: React.ReactNode[];
  className?: string;
  /** Lay rows out in columns, for long lists on wide screens. */
  grid?: boolean;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-1.5">
            {icon} {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {editable ? (
          <Button variant="outline" size="icon-sm" onClick={onAdd} aria-label={`Add to ${title}`}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {children.length === 0 ? (
          <EmptyState compact title={`No ${title.toLowerCase()}`} description={empty} />
        ) : (
          <div
            className={cn(
              "pf-scroll max-h-[440px] overflow-y-auto",
              grid ? "grid gap-x-6 md:grid-cols-2 xl:grid-cols-3 [&>*]:border-b [&>*]:border-slate-100 [&>*]:py-2" : "flex flex-col divide-y divide-slate-100",
            )}
          >
            {children}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Row({
  name,
  meta,
  color,
  badge,
  off,
  editable,
  onEdit,
  onDelete,
  extra,
}: {
  name: string;
  meta: string;
  color?: string;
  /** Shown as a coloured chip instead of the dot, e.g. a board code. */
  badge?: string;
  off?: boolean;
  editable: boolean;
  onEdit: () => void;
  /** Leave out for rows that can't be deleted. */
  onDelete?: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="group flex items-center gap-2 py-2 first:pt-0 last:pb-0">
      {badge ? (
        <span
          className="min-w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-bold text-white"
          style={{ backgroundColor: color ?? "#64748b" }}
        >
          {badge}
        </span>
      ) : (
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" style={color ? { backgroundColor: color } : undefined} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[12px] font-medium text-slate-800">{name}</span>
          {off ? (
            <span className="rounded bg-slate-100 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              Off
            </span>
          ) : null}
        </div>
        <div className="truncate text-[10px] text-slate-400">{meta}</div>
      </div>
      {extra}
      {editable ? (
        <>
          <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Edit ${name}`}>
            <Pencil className="h-3.5 w-3.5 text-slate-400" />
          </Button>
          {onDelete ? (
            <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Delete ${name}`}>
              <Trash2 className="h-3.5 w-3.5 text-slate-400" />
            </Button>
          ) : (
            <span className="w-8" aria-hidden />
          )}
        </>
      ) : null}
    </div>
  );
}

function SetupForm({ editing, onCancel, onSaved }: { editing: Editing; onCancel: () => void; onSaved: (name: string) => void }) {
  const branch = editing.kind === "branch" ? editing.row : undefined;
  const level = editing.kind === "level" ? editing.row : undefined;
  const visaType = editing.kind === "visa-type" ? editing.row : undefined;
  const legend = editing.kind === "legend" ? editing.row : undefined;
  const automatic = Boolean(legend?.systemKey);

  const [form, setForm] = React.useState({
    name: editing.row?.name ?? "",
    code: branch?.code ?? legend?.code ?? "",
    category: (legend?.category ?? "other") as LegendCategory,
    country: branch?.country ?? visaType?.country ?? "",
    timezone: branch?.timezone ?? "Asia/Dubai",
    color: branch?.color ?? level?.color ?? legend?.color ?? (editing.kind === "branch" ? "#0ea5e9" : "#64748b"),
    description: level?.description ?? "",
    validityDays: visaType?.validityDays ? String(visaType.validityDays) : "",
    maxStayDays: visaType?.maxStayDays ? String(visaType.maxStayDays) : "",
    entries: visaType?.entries ?? "multiple",
    alertDays: String(visaType?.alertDays ?? 30),
    allowedDays: visaType?.allowedDays ? String(visaType.allowedDays) : "",
    stayWarnDays: String(visaType?.stayWarnDays ?? 10),
    notes: visaType?.notes ?? "",
    isActive: branch?.isActive ?? visaType?.isActive ?? legend?.isActive ?? true,
  });
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: () => {
      const body =
        editing.kind === "branch"
          ? { name: form.name, code: form.code, country: form.country || null, timezone: form.timezone, color: form.color, isActive: form.isActive }
          : editing.kind === "level"
            ? { name: form.name, color: form.color, description: form.description || null }
            : editing.kind === "legend"
              ? {
                  code: form.code.trim(),
                  name: form.name,
                  color: form.color,
                  ...(automatic ? {} : { category: form.category, isActive: form.isActive }),
                }
              : {
                name: form.name,
                country: form.country || null,
                validityDays: form.validityDays ? Number(form.validityDays) : null,
                maxStayDays: form.maxStayDays ? Number(form.maxStayDays) : null,
                entries: form.entries,
                alertDays: Number(form.alertDays || 30),
                allowedDays: form.allowedDays ? Number(form.allowedDays) : null,
                stayWarnDays: Number(form.stayWarnDays || 0),
                notes: form.notes || null,
                isActive: form.isActive,
              };
      const base = `/api/admin/${ENDPOINT[editing.kind]}`;
      return editing.row
        ? apiFetch(`${base}/${editing.row.id}`, { method: "PATCH", body })
        : apiFetch(base, { method: "POST", body });
    },
    onSuccess: () => onSaved(editing.kind === "legend" ? form.code.toUpperCase() : form.name),
    onError: (caught) => {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (caught.details) setFieldErrors(Object.fromEntries(caught.details.filter((d) => d.path).map((d) => [d.path!, d.message])));
      } else setError("Couldn't save.");
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setFieldErrors({});
        if (form.name.trim().length < 2) return setFieldErrors({ name: "Enter a name of at least 2 characters." });
        if (editing.kind === "branch" && form.code.trim().length < 2) return setFieldErrors({ code: "Enter a short code, e.g. KSA." });
        if (editing.kind === "legend" && !form.code.trim()) return setFieldErrors({ code: "Enter the code shown on the board, e.g. WH." });
        save.mutate();
      }}
    >
      <FormError message={error} />
      <FormGrid>
        {editing.kind === "legend" ? (
          <Field label="Code" required error={fieldErrors.code} hint="What the board shows, e.g. WH.">
            <Input value={form.code} onChange={(event) => set("code", event.target.value.toUpperCase())} maxLength={16} autoFocus />
          </Field>
        ) : null}
        <Field label={editing.kind === "legend" ? "Meaning" : "Name"} required error={fieldErrors.name}>
          <Input
            value={form.name}
            onChange={(event) => set("name", event.target.value)}
            autoFocus={editing.kind !== "legend"}
            placeholder={
              editing.kind === "branch"
                ? "e.g. Saudi Arabia"
                : editing.kind === "level"
                  ? "e.g. Supervisor"
                  : editing.kind === "legend"
                    ? "e.g. Warehouse"
                    : "e.g. KSA work visit"
            }
          />
        </Field>
        {editing.kind === "legend" ? (
          <Field
            label="Counts as"
            className="sm:col-span-2"
            hint={automatic ? "CrewFlow fills this code in itself, so what it counts as can't change." : "Which daily total on the board this code adds to."}
          >
            <Select value={form.category} disabled={automatic} onChange={(event) => set("category", event.target.value as LegendCategory)}>
              {LEGEND_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {LEGEND_CATEGORY_LABELS[category]}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {editing.kind === "branch" ? (
          <Field label="Code" required error={fieldErrors.code} hint="Short label used in lists, e.g. KSA.">
            <Input value={form.code} onChange={(event) => set("code", event.target.value.toUpperCase())} maxLength={16} />
          </Field>
        ) : null}
        {editing.kind === "branch" || editing.kind === "visa-type" ? (
          <Field
            label="Country"
            error={fieldErrors.country}
            hint={
              editing.kind === "branch"
                ? "Where this branch's crew live. Jobs in other countries count as travel."
                : "Trips to this country use this visa."
            }
          >
            <CountrySelect value={form.country} onChange={(value) => set("country", value)} />
          </Field>
        ) : null}
        {editing.kind === "branch" ? (
          <Field label="Time zone" error={fieldErrors.timezone} hint="e.g. Asia/Riyadh, Asia/Qatar.">
            <Input value={form.timezone} onChange={(event) => set("timezone", event.target.value)} />
          </Field>
        ) : null}
        {editing.kind === "visa-type" ? (
          <>
            <Field label="Entries">
              <Select value={form.entries} onChange={(event) => set("entries", event.target.value as "single" | "multiple")}>
                <option value="multiple">{VISA_ENTRY_LABELS.multiple}</option>
                <option value="single">{VISA_ENTRY_LABELS.single}</option>
              </Select>
            </Field>
            <Field label="Valid for (days)" error={fieldErrors.validityDays} hint="Optional. Fills in the expiry from the issue date.">
              <Input type="number" min={1} max={3650} value={form.validityDays} onChange={(event) => set("validityDays", event.target.value)} />
            </Field>
            <Field label="Max stay (days)" error={fieldErrors.maxStayDays} hint="Optional. Longest single stay allowed.">
              <Input type="number" min={1} max={3650} value={form.maxStayDays} onChange={(event) => set("maxStayDays", event.target.value)} />
            </Field>
            <Field label="Warn before expiry (days)" required error={fieldErrors.alertDays}>
              <Input type="number" min={1} max={365} value={form.alertDays} onChange={(event) => set("alertDays", event.target.value)} />
            </Field>
            <Field
              label="Days allowed in the country"
              error={fieldErrors.allowedDays}
              hint="Optional. Total days across all trips, e.g. 90. CrewFlow counts KSA-1, KSA-2… and stops bookings past it. Leave empty for residence visas."
            >
              <Input type="number" min={1} max={3650} value={form.allowedDays} onChange={(event) => set("allowedDays", event.target.value)} />
            </Field>
            <Field label="Warn when this many days are left" error={fieldErrors.stayWarnDays} hint="Bookings and the Travel page warn from here on.">
              <Input
                type="number"
                min={0}
                max={365}
                value={form.stayWarnDays}
                disabled={!form.allowedDays}
                onChange={(event) => set("stayWarnDays", event.target.value)}
              />
            </Field>
          </>
        ) : null}
      </FormGrid>
      {editing.kind === "level" ? (
        <Field label="Description" hint="Optional, e.g. “Supervisors, leads and department admins”.">
          <Input value={form.description} onChange={(event) => set("description", event.target.value)} />
        </Field>
      ) : null}
      {editing.kind === "visa-type" ? (
        <Field label="Notes" hint="Optional: anything people should know about this visa.">
          <Textarea rows={2} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
        </Field>
      ) : null}
      {editing.kind !== "visa-type" ? <ColorField value={form.color} onChange={(value) => set("color", value)} /> : null}
      {editing.kind !== "level" && !automatic ? (
        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
          <span>
            <span className="block text-[12px] font-medium text-slate-800">In use</span>
            <span className="block text-[11px] text-slate-500">
              {editing.kind === "branch"
                ? "Switched off, it can't be picked for new crew. Existing crew keep it."
                : editing.kind === "legend"
                  ? "Switched off, it can't be picked on the board. Days that already have it keep it."
                  : "Switched off, it can't be picked for new visas. Existing visas keep it."}
            </span>
          </span>
          <Switch checked={form.isActive} onCheckedChange={(value) => set("isActive", value)} aria-label="In use" />
        </label>
      ) : null}
      <FormActions onCancel={onCancel} pending={save.isPending} submitLabel={editing.row ? "Save changes" : `Add ${NOUN[editing.kind]}`} />
    </form>
  );
}
