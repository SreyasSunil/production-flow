"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownRight, ArrowUpRight, CheckCircle2, Info, Pencil, Plane, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Avatar, Switch } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PageHeader, SegmentedControl, Spinner, TableShell, Td, Th, Tr } from "@/components/ui/layout-bits";
import { ListSkeleton, SkeletonRegion, TableSkeleton } from "@/components/skeletons";
import { FormActions, FormError, FormGrid } from "@/components/forms/form-utils";
import { CountrySelect } from "@/components/forms/country-select";
import { ConflictList } from "@/components/forms/conflict-list";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { useSession } from "@/components/shell/session";
import { can } from "@/components/shell/nav-config";
import { useEmployee, useLookups, useTravelAlerts, useTrips } from "@/lib/queries";
import { apiFetch, ApiError } from "@/lib/client";
import { addDaysOnly, formatDate, formatRange, relativeFromToday, todayDateOnly } from "@/lib/dates";
import { countryShort, sameCountry } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { UsagePill } from "@/components/team/usage-pill";
import type { Conflict, TripRow } from "@/lib/types";

type Period = "upcoming" | "past" | "all";

export default function TravelPage() {
  const user = useSession();
  const queryClient = useQueryClient();
  const { data: lookups } = useLookups();
  const canManage = can(user, "travel.manage");
  const [period, setPeriod] = React.useState<Period>("upcoming");
  const [employeeId, setEmployeeId] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [editing, setEditing] = React.useState<TripRow | "new" | null>(null);
  const [removing, setRemoving] = React.useState<TripRow | null>(null);

  const today = todayDateOnly();
  const range =
    period === "upcoming" ? { from: today, to: undefined } : period === "past" ? { from: addDaysOnly(today, -365), to: addDaysOnly(today, -1) } : {};
  const trips = useTrips({ ...range, employeeId: employeeId || undefined, country: country || undefined });
  const alerts = useTravelAlerts();
  const items = React.useMemo(() => {
    const rows = trips.data?.items ?? [];
    // Past trips read best newest first; upcoming ones soonest first.
    return period === "past" ? [...rows].reverse() : rows;
  }, [trips.data, period]);

  const branchesWithoutCountry = (lookups?.branches ?? []).filter((branch) => branch.isActive && !branch.country);

  const refresh = () => {
    for (const key of ["trips", "travel-alerts", "board", "employee"]) queryClient.invalidateQueries({ queryKey: [key] });
  };
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/trips/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Trip removed.");
      setRemoving(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Couldn't remove the trip."),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="People"
        title="Travel"
        description="Trips abroad and the visa each one uses. Booking someone on a job in another country adds the trip for you; adjust the travel days here."
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-3.5 w-3.5" /> Add trip
            </Button>
          ) : null
        }
      />

      {branchesWithoutCountry.length ? (
        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs text-sky-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {branchesWithoutCountry.map((branch) => branch.name).join(", ")} {branchesWithoutCountry.length === 1 ? "has" : "have"} no country
            yet. Set one in Administration → Crew setup so CrewFlow can tell when someone travels for a job.
          </span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Arriving and leaving soon</CardTitle>
            <CardDescription>Entries into and exits from a country in the next 14 days.</CardDescription>
          </CardHeader>
          <CardContent>
            {alerts.isLoading ? (
              <SkeletonRegion label="Loading arrivals and departures">
                <ListSkeleton rows={3} />
              </SkeletonRegion>
            ) : !alerts.data?.movements.length ? (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Nobody is arriving or leaving in the next two weeks.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100">
                {alerts.data.movements.slice(0, 8).map((movement) => (
                  <li key={`${movement.id}-${movement.kind}`} className="flex items-center gap-3 py-2">
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                        movement.kind === "entry" ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-600",
                      )}
                      aria-hidden
                    >
                      {movement.kind === "entry" ? <ArrowDownRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/team/${movement.employeeId}`} className="truncate text-sm font-medium text-slate-800 hover:underline">
                        {movement.employeeName}
                      </Link>
                      <div className="text-[11px] text-slate-500">
                        {movement.kind === "entry" ? "Arrives in" : "Leaves"} {movement.country}
                        {movement.projectName ? ` · ${movement.projectName}` : ""}
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <div className="font-medium text-slate-700">{formatDate(movement.date, "EEE dd MMM")}</div>
                      <div className="text-[11px] text-slate-500">{relativeFromToday(movement.date)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Visas running out of days</CardTitle>
            <CardDescription>Visas close to (or over) the number of days they allow, counting planned trips.</CardDescription>
          </CardHeader>
          <CardContent>
            {alerts.isLoading ? (
              <SkeletonRegion label="Loading visa days">
                <ListSkeleton rows={3} />
              </SkeletonRegion>
            ) : !alerts.data?.lowVisas.length ? (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Every counted visa has plenty of days left.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100">
                {alerts.data.lowVisas.slice(0, 8).map((visa) => (
                  <li key={visa.employeeVisaId} className="flex items-center gap-3 py-2">
                    <Avatar name={visa.employeeName} color={visa.employeeColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/team/${visa.employeeId}`} className="truncate text-sm font-medium text-slate-800 hover:underline">
                        {visa.employeeName}
                      </Link>
                      <div className="text-[11px] text-slate-500">{visa.visaTypeName}</div>
                    </div>
                    <div className="flex flex-col items-end gap-0.5">
                      <UsagePill usage={visa.usage} />
                      <span className="text-[11px] text-slate-500">
                        {visa.usage.status === "over"
                          ? `${Math.abs(visa.usage.remainingDays ?? 0)} over`
                          : `${visa.usage.remainingDays} left`}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <SegmentedControl
            value={period}
            onChange={setPeriod}
            options={[
              { value: "upcoming", label: "Current and upcoming" },
              { value: "past", label: "Past year" },
              { value: "all", label: "All" },
            ]}
          />
          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:justify-end">
            <Select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} aria-label="All crew" className="md:w-56">
              <option value="">All crew</option>
              {(lookups?.employees ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
            <div className="md:w-56">
              <CountrySelect value={country} onChange={setCountry} placeholder="All countries" ariaLabel="All countries" />
            </div>
          </div>
        </div>
      </Card>

      {trips.isLoading ? (
        <SkeletonRegion label="Loading trips">
          <TableSkeleton rows={6} />
        </SkeletonRegion>
      ) : trips.isError ? (
        <EmptyState
          icon={<Plane />}
          title="Trips didn't load"
          description="Check your connection and try again."
          action={
            <Button size="sm" variant="outline" onClick={() => trips.refetch()}>
              Try again
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Plane />}
          title={period === "upcoming" ? "No trips coming up" : "No trips found"}
          description={
            canManage
              ? "Book someone on a job in another country and the trip appears here, or add one by hand."
              : "Trips appear here when crew are booked on jobs in another country."
          }
          action={
            canManage ? (
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus className="h-3.5 w-3.5" /> Add trip
              </Button>
            ) : null
          }
        />
      ) : (
        <TableShell>
          <table className="w-full">
            <thead>
              <tr>
                <Th>Crew</Th>
                <Th>Country</Th>
                <Th>Dates</Th>
                <Th className="text-right">Days</Th>
                <Th>Visa</Th>
                <Th>Why</Th>
                {canManage ? <Th className="w-20" /> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((trip) => (
                <Tr key={trip.id}>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Avatar name={trip.employeeName} color={trip.employeeColor} size="sm" />
                      <div className="min-w-0">
                        <Link href={`/team/${trip.employeeId}`} className="block truncate text-sm font-medium text-slate-800 hover:underline">
                          {trip.employeeName}
                        </Link>
                        <div className="truncate text-[11px] text-slate-500">
                          {trip.departmentName}
                          {trip.branchName ? ` · ${trip.branchName}` : ""}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-700">{trip.countryShort}</span>{" "}
                    <span className="text-xs text-slate-600">{trip.country}</span>
                  </Td>
                  <Td className="whitespace-nowrap text-xs">
                    <div className="font-medium text-slate-700">{formatRange(trip.entryDate, trip.exitDate, "dd MMM yyyy")}</div>
                    {trip.departOn ? <div className="text-[11px] text-slate-500">Travels {formatDate(trip.departOn, "dd MMM")}</div> : null}
                  </Td>
                  <Td className="text-right tabular-nums">{trip.days}</Td>
                  <Td>
                    {trip.employeeVisaId ? (
                      <div className="flex flex-col items-start gap-0.5">
                        <span className="text-xs text-slate-700">{trip.visaTypeName}</span>
                        <UsagePill usage={trip.usage} />
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600">
                        <ShieldAlert className="h-3.5 w-3.5" /> No valid visa
                      </span>
                    )}
                  </Td>
                  <Td className="text-xs text-slate-600">
                    {trip.projectName ? (
                      <>
                        <Link href={`/projects/${trip.projectId}`} className="font-medium text-indigo-600 hover:underline">
                          {trip.projectName}
                        </Link>
                        <div className="text-[11px] text-slate-500">{trip.autoManaged ? "Follows the booking" : "Adjusted by hand"}</div>
                      </>
                    ) : (
                      <span>{trip.notes || "Added by hand"}</span>
                    )}
                    {trip.overrideReason ? (
                      <div className="mt-0.5 text-[11px] text-amber-700" title={trip.overrideReason}>
                        Over the visa limit — approved
                      </div>
                    ) : null}
                  </Td>
                  {canManage ? (
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${trip.employeeName}'s trip`} onClick={() => setEditing(trip)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="destructive-ghost"
                          size="icon-sm"
                          aria-label={`Remove ${trip.employeeName}'s trip`}
                          onClick={() => setRemoving(trip)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </Td>
                  ) : null}
                </Tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => (!open ? setEditing(null) : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add a trip" : "Edit trip"}</DialogTitle>
            <DialogDescription>
              Arrival and leaving days both count as days in the country. CrewFlow checks the visa before saving.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {editing !== null ? (
              <TripForm
                trip={editing === "new" ? null : editing}
                canOverride={can(user, "assignments.override_conflicts")}
                onDone={() => {
                  setEditing(null);
                  refresh();
                }}
                onCancel={() => setEditing(null)}
              />
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => (!open ? setRemoving(null) : null)}
        title="Remove this trip?"
        description={
          removing
            ? `${removing.employeeName}'s trip to ${removing.country} (${formatRange(removing.entryDate, removing.exitDate)}) will be removed and its days no longer count on the visa.`
            : ""
        }
        confirmLabel="Remove trip"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}

function TripForm({
  trip,
  canOverride,
  onDone,
  onCancel,
}: {
  trip: TripRow | null;
  canOverride: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { data: lookups } = useLookups();
  const [form, setForm] = React.useState({
    employeeId: trip?.employeeId ?? "",
    country: trip?.country ?? "",
    departOn: trip?.departOn ?? "",
    entryDate: trip?.entryDate ?? "",
    exitDate: trip?.exitDate ?? "",
    employeeVisaId: trip?.employeeVisaId ?? "",
    notes: trip?.notes ?? "",
    overrideConflicts: false,
    overrideReason: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const person = useEmployee(form.employeeId || undefined);
  const visasHere = (person.data?.visas ?? []).filter((visa) => form.country && sameCountry(visa.country, form.country));

  // Re-check the visa whenever the trip changes, so problems show before saving.
  const [check, setCheck] = React.useState<{ loading: boolean; conflicts: Conflict[]; visaId: string | null } | null>(null);
  const ready = form.employeeId && form.country && form.entryDate && form.exitDate && form.entryDate <= form.exitDate;
  React.useEffect(() => {
    if (!ready) {
      setCheck(null);
      return;
    }
    let cancelled = false;
    setCheck((current) => ({ loading: true, conflicts: current?.conflicts ?? [], visaId: current?.visaId ?? null }));
    const timer = setTimeout(async () => {
      try {
        const result = await apiFetch<{ visaId: string | null; conflicts: Conflict[] }>("/api/trips/preview", {
          method: "POST",
          body: {
            employeeId: form.employeeId,
            country: form.country,
            entryDate: form.entryDate,
            exitDate: form.exitDate,
            employeeVisaId: form.employeeVisaId || null,
            excludeTripId: trip?.id ?? null,
          },
        });
        if (!cancelled) setCheck({ loading: false, ...result });
      } catch (caught) {
        if (!cancelled) setCheck({ loading: false, conflicts: [], visaId: null });
        if (!cancelled && caught instanceof ApiError) setError(caught.message);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, form.employeeId, form.country, form.entryDate, form.exitDate, form.employeeVisaId, trip?.id]);

  const blocking = (check?.conflicts ?? []).filter((conflict) => conflict.severity === "error");
  const blocked = blocking.length > 0 && !(form.overrideConflicts && form.overrideReason.trim().length >= 10);
  const usedVisa = person.data?.visas.find((visa) => visa.id === (form.employeeVisaId || check?.visaId));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        country: form.country,
        departOn: form.departOn || null,
        entryDate: form.entryDate,
        exitDate: form.exitDate,
        employeeVisaId: form.employeeVisaId || null,
        notes: form.notes.trim() || null,
        overrideConflicts: form.overrideConflicts,
        overrideReason: form.overrideConflicts ? form.overrideReason.trim() : null,
      };
      return trip
        ? apiFetch(`/api/trips/${trip.id}`, { method: "PATCH", body })
        : apiFetch("/api/trips", { method: "POST", body: { ...body, employeeId: form.employeeId } });
    },
    onSuccess: () => {
      toast.success(trip ? "Trip updated." : "Trip added.");
      onDone();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Couldn't save the trip."),
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        save.mutate();
      }}
    >
      <FormError message={error} />
      {trip?.autoManaged ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          This trip follows the booking on {trip.projectName}. Once you change it here, it stops moving with the booking.
        </p>
      ) : null}
      <FormGrid>
        <Field label="Crew member" required className="sm:col-span-2">
          <Select
            value={form.employeeId}
            disabled={Boolean(trip)}
            onChange={(event) => {
              set("employeeId", event.target.value);
              set("employeeVisaId", "");
            }}
            required
          >
            <option value="">Choose a person</option>
            {(lookups?.employees ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Country" required>
          <CountrySelect
            value={form.country}
            onChange={(value) => {
              set("country", value);
              set("employeeVisaId", "");
            }}
            required
          />
        </Field>
        <Field label="Travel day" hint="Optional: the day they fly, if before arriving.">
          <Input type="date" value={form.departOn} max={form.entryDate || undefined} onChange={(event) => set("departOn", event.target.value)} />
        </Field>
        <Field label="Arrives" required>
          <Input
            type="date"
            value={form.entryDate}
            onChange={(event) => {
              set("entryDate", event.target.value);
              if (!form.exitDate || form.exitDate < event.target.value) set("exitDate", event.target.value);
            }}
            required
          />
        </Field>
        <Field label="Leaves" required>
          <Input type="date" value={form.exitDate} min={form.entryDate || undefined} onChange={(event) => set("exitDate", event.target.value)} required />
        </Field>
        <Field
          label="Visa used"
          className="sm:col-span-2"
          hint={
            form.employeeId && form.country && !visasHere.length && !person.isLoading
              ? `No ${countryShort(form.country)} visa on file for this person. Add it on their profile's Visas tab.`
              : "Leave on automatic and CrewFlow picks the visa that's valid on arrival."
          }
        >
          <Select value={form.employeeVisaId} onChange={(event) => set("employeeVisaId", event.target.value)}>
            <option value="">Automatic{usedVisa && !form.employeeVisaId ? ` — ${usedVisa.visaTypeName}` : ""}</option>
            {visasHere.map((visa) => (
              <option key={visa.id} value={visa.id}>
                {visa.visaTypeName}
                {visa.expiresOn ? ` · expires ${formatDate(visa.expiresOn)}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea value={form.notes} onChange={(event) => set("notes", event.target.value)} rows={2} maxLength={1000} placeholder="Flight, hotel or anything worth knowing" />
        </Field>
      </FormGrid>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Visa check</div>
          {check?.loading ? <Spinner /> : null}
        </div>
        {!ready ? (
          <p className="text-xs text-slate-500">Pick the person, country and dates to check the visa.</p>
        ) : !check || (check.loading && !check.conflicts.length) ? (
          <p className="text-xs text-slate-500">Checking…</p>
        ) : check.conflicts.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            The visa covers this trip{usedVisa?.usage?.allowedDays ? ` (${usedVisa.visaTypeName})` : ""}.
          </div>
        ) : (
          <ConflictList conflicts={check.conflicts} />
        )}
        {blocking.length > 0 ? (
          <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5">
            {canOverride ? (
              <>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-medium text-slate-700">Save anyway (recorded with your reason)</span>
                  <Switch checked={form.overrideConflicts} onCheckedChange={(value) => set("overrideConflicts", value)} />
                </label>
                {form.overrideConflicts ? (
                  <Textarea
                    value={form.overrideReason}
                    onChange={(event) => set("overrideReason", event.target.value)}
                    placeholder="Why is this trip going ahead? e.g. new visa already applied for"
                    rows={2}
                    className="mt-2 text-xs"
                  />
                ) : null}
              </>
            ) : (
              <p className="flex items-center gap-1.5 text-[11px] text-rose-700">
                <ShieldAlert className="h-3.5 w-3.5" />
                The visa doesn&rsquo;t allow this trip. Change the dates or ask a manager who can approve exceptions.
              </p>
            )}
          </div>
        ) : null}
      </div>

      <FormActions onCancel={onCancel} pending={save.isPending} disabled={blocked || !ready} submitLabel={trip ? "Save trip" : "Add trip"} />
    </form>
  );
}
