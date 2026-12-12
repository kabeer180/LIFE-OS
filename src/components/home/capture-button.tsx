"use client";

import { Plus } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useShell, type CaptureDefaults, type CaptureKind } from "@/components/shell/shell-context";

/** Opens the capture dialog on a given tab. Usable from Server Components. */
export function CaptureButton({
  kind,
  label,
  variant = "secondary",
  size = "sm",
  defaults,
  className,
}: {
  kind: CaptureKind;
  label: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  defaults?: CaptureDefaults;
  className?: string;
}) {
  const { openCapture } = useShell();
  return (
    <Button variant={variant} size={size} className={className} onClick={() => openCapture(kind, defaults)}>
      <Plus /> {label}
    </Button>
  );
}
