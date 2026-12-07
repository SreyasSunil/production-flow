"use client";

import * as React from "react";
import { Download, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ExportLink({
  href,
  label = "Export CSV",
  className,
  variant = "outline",
}: {
  href: string;
  label?: string;
  className?: string;
  variant?: "outline" | "ghost" | "secondary";
}) {
  return (
    <a
      href={href}
      download
      className={cn(buttonVariants({ variant, size: "sm" }), "inline-flex", className)}
    >
      <Download className="h-3.5 w-3.5" />
      {label}
    </a>
  );
}

export function PrintButton({ label = "Print", className }: { label?: string; className?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={() => window.print()}
    >
      <Printer className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}
