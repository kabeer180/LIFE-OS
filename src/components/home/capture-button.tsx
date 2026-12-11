"use client";

import { Plus } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useShell, type CaptureKind } from "@/components/shell/shell-context";

/** Opens the capture dialog on a given tab. Usable from Server Components. */
export function CaptureButton({
  kind,
  label,
  variant = "secondary",
  size = "sm",
}: {
  kind: CaptureKind;
  label: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}) {
  const { openCapture } = useShell();
  return (
    <Button variant={variant} size={size} onClick={() => openCapture(kind)}>
      <Plus /> {label}
    </Button>
  );
}
