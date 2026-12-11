"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClient = () => Intl.DateTimeFormat().resolvedOptions().timeZone || null;
const getServer = () => null;

/** The browser's IANA time zone, or null during server rendering. */
export function useDetectedTimeZone() {
  return useSyncExternalStore(subscribe, getClient, getServer);
}
