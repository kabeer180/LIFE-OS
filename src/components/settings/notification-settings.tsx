"use client";

import * as React from "react";
import { toast } from "sonner";
import { BROWSER_NOTIFY_KEY } from "@/components/shell/status-controls";
import { saveNotificationPreferences } from "@/server/actions/profile";

function Toggle({
  id,
  label,
  detail,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  detail: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm text-ink-1">{label}</span>
        <span className="block text-[12px] leading-snug text-ink-3">{detail}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={
          "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 " +
          (checked ? "border-brass bg-brass" : "border-line-strong bg-surface-3")
        }
      >
        <span
          aria-hidden
          className={"inline-block size-3.5 rounded-full transition-transform " + (checked ? "translate-x-[18px] bg-brass-ink" : "translate-x-[3px] bg-ink-3")}
        />
      </button>
    </li>
  );
}

type Permission = "default" | "granted" | "denied" | "unsupported";

const subscribe = () => () => {};
function readPermission(): Permission {
  return typeof Notification === "undefined" ? "unsupported" : (Notification.permission as Permission);
}
function readBrowserPref() {
  return window.localStorage.getItem(BROWSER_NOTIFY_KEY) === "on";
}

/**
 * In-app nudges (stored on the profile) and system notifications in this
 * browser (stored in this browser only, since permission is per device).
 */
export function NotificationSettings({ nudgePlan, nudgeShutdown }: { nudgePlan: boolean; nudgeShutdown: boolean }) {
  const [plan, setPlan] = React.useState(nudgePlan);
  const [shutdown, setShutdown] = React.useState(nudgeShutdown);
  const [pending, start] = React.useTransition();
  const initialPermission = React.useSyncExternalStore(subscribe, readPermission, () => "unsupported" as Permission);
  const initialBrowser = React.useSyncExternalStore(subscribe, readBrowserPref, () => false);
  const [permission, setPermission] = React.useState<Permission | null>(null);
  const [browser, setBrowser] = React.useState<boolean | null>(null);
  const perm = permission ?? initialPermission;
  const browserOn = (browser ?? initialBrowser) && perm === "granted";

  const save = (next: { nudge_plan: boolean; nudge_shutdown: boolean }, revert: () => void) =>
    start(async () => {
      const r = await saveNotificationPreferences(next);
      if (r.ok) toast.success(r.message ?? "Saved.");
      else {
        revert();
        toast.error(r.message ?? "Couldn't save.");
      }
    });

  const toggleBrowser = async (on: boolean) => {
    if (!on) {
      window.localStorage.setItem(BROWSER_NOTIFY_KEY, "off");
      setBrowser(false);
      return;
    }
    if (perm === "unsupported") return;
    let result: Permission = perm;
    if (perm !== "granted") {
      result = (await Notification.requestPermission()) as Permission;
      setPermission(result);
    }
    if (result === "granted") {
      window.localStorage.setItem(BROWSER_NOTIFY_KEY, "on");
      setBrowser(true);
      new Notification("LifeOS", { body: "Notifications are on for this browser." });
    } else {
      toast.error("The browser blocked notifications. Allow them for this site in your browser's settings, then try again.");
    }
  };

  return (
    <ul className="divide-y divide-line border-y border-line">
      <Toggle
        id="nudge-plan"
        label="Morning planning nudge"
        detail="A notification when your day starts, if you haven't planned it yet."
        checked={plan}
        disabled={pending}
        onChange={(v) => {
          setPlan(v);
          save({ nudge_plan: v, nudge_shutdown: shutdown }, () => setPlan(!v));
        }}
      />
      <Toggle
        id="nudge-shutdown"
        label="Evening shutdown nudge"
        detail="A notification an hour before your day ends, if you haven't closed it yet."
        checked={shutdown}
        disabled={pending}
        onChange={(v) => {
          setShutdown(v);
          save({ nudge_plan: plan, nudge_shutdown: v }, () => setShutdown(!v));
        }}
      />
      <Toggle
        id="browser-notifications"
        label="System notifications in this browser"
        detail={
          perm === "unsupported"
            ? "This browser doesn't support notifications."
            : perm === "denied"
              ? "Blocked by the browser. Allow notifications for this site in your browser's settings."
              : "Reminders also pop up as system notifications while LifeOS is open in a tab. Without this, they appear inside the app."
        }
        checked={browserOn}
        disabled={perm === "unsupported" || perm === "denied"}
        onChange={(v) => void toggleBrowser(v)}
      />
    </ul>
  );
}
