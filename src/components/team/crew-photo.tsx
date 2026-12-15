"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, X } from "lucide-react";
import { Avatar } from "@/components/ui/controls";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { apiFetch, ApiError } from "@/lib/client";
import { cn } from "@/lib/utils";

// Photos are shown at most about 64 px wide (board header) or 96 px on high-density screens,
// so a 256 px square keeps them sharp while staying around 20 KB.
const PHOTO_SIZE = 256;

/** Crops the picture to a centred square and shrinks it, so the upload is small whatever was picked. */
async function toSquareJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't resize pictures.");
  // Faces sit in the upper part of most portraits, so a tall picture is cropped from nearer the top.
  const sx = (bitmap.width - side) / 2;
  const sy = bitmap.height > bitmap.width ? (bitmap.height - side) * 0.25 : (bitmap.height - side) / 2;
  context.drawImage(bitmap, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function CrewPhoto({
  employeeId,
  name,
  color,
  photoUrl,
  canEdit,
}: {
  employeeId: string;
  name: string;
  color: string;
  photoUrl: string | null;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [confirmRemove, setConfirmRemove] = React.useState(false);

  const refresh = () => {
    // The photo appears on the profile, the crew list and the status board.
    queryClient.invalidateQueries({ queryKey: ["employee", employeeId] });
    queryClient.invalidateQueries({ queryKey: ["employees"] });
    queryClient.invalidateQueries({ queryKey: ["board"] });
  };

  async function upload(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("That file isn't a picture.", { description: "Pick a JPG, PNG or WebP photo." });
      return;
    }
    setBusy(true);
    try {
      const photo = await toSquareJpeg(file);
      await apiFetch(`/api/employees/${employeeId}/photo`, { method: "PUT", body: { photo } });
      toast.success("Photo updated.");
      refresh();
    } catch (error) {
      toast.error("Couldn't update the photo.", {
        description: error instanceof ApiError ? error.message : "Try a different picture.",
      });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await apiFetch(`/api/employees/${employeeId}/photo`, { method: "DELETE" });
      toast.success("Photo removed.");
      setConfirmRemove(false);
      refresh();
    } catch (error) {
      toast.error("Couldn't remove the photo.", { description: error instanceof ApiError ? error.message : undefined });
    } finally {
      setBusy(false);
    }
  }

  const avatar = <Avatar name={name} color={color} src={photoUrl} size="xl" />;
  if (!canEdit) return avatar;

  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={photoUrl ? `Change ${name}'s photo` : `Add a photo of ${name}`}
        title={photoUrl ? "Change photo" : "Add photo"}
        className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        {avatar}
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100",
            busy && "opacity-100",
          )}
          aria-hidden
        >
          {busy ? <span className="text-[10px] font-semibold">Saving…</span> : <Camera className="h-5 w-5" />}
        </span>
      </button>
      {photoUrl ? (
        <button
          type="button"
          onClick={() => setConfirmRemove(true)}
          disabled={busy}
          aria-label={`Remove ${name}'s photo`}
          title="Remove photo"
          className="absolute -right-1 -top-1 hidden h-5 w-5 items-center justify-center rounded-full bg-white text-slate-600 shadow ring-1 ring-slate-200 hover:text-red-600 group-hover:flex focus-visible:flex"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={`Remove ${name}'s photo?`}
        description="Their initials will show instead. You can add a new photo at any time."
        confirmLabel="Remove photo"
        destructive
        pending={busy}
        onConfirm={remove}
      />
    </span>
  );
}
