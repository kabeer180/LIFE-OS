"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/** Confirmations passed in the URL by server redirects, shown once and then removed from the address. */
const FLASH: Record<string, Record<string, string>> = {
  password: { updated: "Password changed. You're signed in." },
};

export function FlashToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const shown = React.useRef(false);

  React.useEffect(() => {
    if (shown.current) return;
    for (const [key, messages] of Object.entries(FLASH)) {
      const message = messages[params.get(key) ?? ""];
      if (!message) continue;
      shown.current = true;
      toast.success(message);
      const rest = new URLSearchParams(params);
      rest.delete(key);
      router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
      break;
    }
  }, [params, pathname, router]);

  return null;
}
