"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/input";
import { apiFetch, ApiError } from "@/lib/client";
import { useLookups } from "@/lib/queries";
import type { AssignmentRow } from "@/lib/types";

export function ReplaceTeamDialog({
  assignment,
  onOpenChange,
  onDone,
}: {
  assignment: AssignmentRow | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const { data: lookups } = useLookups();
  const [employeeId, setEmployeeId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (assignment) {
      setEmployeeId("");
      setReason("");
      setError(null);
    }
  }, [assignment]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/assignments/${assignment?.id}/replace`, {
        method: "POST",
        body: { employeeId, reason, overrideConflicts: false },
      }),
    onSuccess: () => {
      toast.success("Crew member replaced. The change is recorded in history.");
      onDone();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Unable to replace crew member."),
  });

  const candidates = lookups?.employees.filter((employee) => employee.id !== assignment?.employeeId) ?? [];

  return (
    <Dialog open={!!assignment} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!employeeId) {
              setError("Select the replacement crew member.");
              return;
            }
            if (reason.trim().length < 5) {
              setError("Explain why this crew member is being replaced.");
              return;
            }
            mutation.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Replace crew member</DialogTitle>
            <DialogDescription>
              {assignment
                ? `${assignment.employeeName} will be replaced on ${assignment.projectName}. A new history entry is recorded; the original allocation stays intact.`
                : undefined}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3.5">
            <Field label="Replacement crew member" required>
              <Select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} autoFocus>
                <option value="">Select a person</option>
                {candidates.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name} — {employee.designationName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reason for replacement" required>
              <Textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                placeholder="e.g. Prior commitment, client request, illness cover…"
              />
            </Field>
            {error ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                {error}
              </p>
            ) : null}
          </DialogBody>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Replacing…" : "Replace crew member"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
