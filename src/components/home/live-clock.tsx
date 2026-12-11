"use client";

import * as React from "react";

/** Clock in the user's time zone; server renders the first value so there is no layout shift. */
export function LiveClock({ timeZone, initial }: { timeZone: string; initial: string }) {
  const [value, setValue] = React.useState(initial);
  React.useEffect(() => {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const tick = () => setValue(f.format(new Date()));
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, [timeZone]);
  return <time className="font-numeric">{value}</time>;
}
