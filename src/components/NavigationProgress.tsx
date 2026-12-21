"use client";

import { useEffect, useOptimistic, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

import { UiText } from "@/components/UiText";

export function LoadingScreen() {
  return (
    <div className="portal-loading" role="status" aria-atomic="true">
      <div className="portal-loading-screen">
        <div aria-hidden="true" className="text-3xl font-bold text-heading">
          アニ<span className="bg-gradient-to-r from-violet-500 to-sky-500 bg-clip-text text-transparent">サーチ</span>
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-secondary">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 text-violet-ink motion-safe:animate-spin" />
          <UiText text="Loading…" />
        </div>
      </div>
    </div>
  );
}

export function NavigationProgress({ children }: { children: ReactNode }) {
  const [pending, setPending] = useOptimistic(false);

  useEffect(() => {
    // The router fires this inside its React transition. Commit or cancellation clears it.
    const start = () => setPending(true);
    window.addEventListener("animemo:navigate", start);
    return () => window.removeEventListener("animemo:navigate", start);
  }, [setPending]);

  return (
    <>
      {pending && <LoadingScreen />}
      <main className="portal-main" aria-busy={pending} inert={pending}>{children}</main>
    </>
  );
}
