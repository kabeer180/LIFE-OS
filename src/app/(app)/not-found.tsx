import { NotFoundContent } from "@/components/common/not-found-content";

/** Rendered inside the app shell, which already provides the main landmark. */
export default function NotFound() {
  return (
    <div className="grid min-h-[70dvh] place-items-center px-6">
      <NotFoundContent />
    </div>
  );
}
