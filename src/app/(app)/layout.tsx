import { Suspense } from "react";
import { ShellProvider } from "@/components/shell/shell-context";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { TopbarStatus } from "@/components/shell/topbar-status";
import { CommandPalette } from "@/components/shell/command-palette";
import { ShortcutsDialog } from "@/components/shell/shortcuts-dialog";
import { QuickCaptureLoader } from "@/components/capture/quick-capture-loader";
import { Skeleton } from "@/components/ui/misc";
import { FlashToast } from "@/components/common/flash-toast";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ShellProvider>
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            status={
              <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
                <TopbarStatus />
              </Suspense>
            }
          />
          <main className="flex-1">{children}</main>
        </div>
      </div>
      <CommandPalette />
      <ShortcutsDialog />
      <Suspense fallback={null}>
        <QuickCaptureLoader />
      </Suspense>
      <Suspense fallback={null}>
        <FlashToast />
      </Suspense>
    </ShellProvider>
  );
}
