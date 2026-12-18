"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorProps) {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7B1113]/10 text-[#7B1113]">
        <AlertTriangle className="h-6 w-6" strokeWidth={1.5} />
      </span>
      <h2 className="text-lg font-semibold text-zinc-950">
        Something tripped on campus
      </h2>
      <p className="mt-1.5 text-sm text-zinc-600">
        {error.message || "An unexpected error occurred while loading this view."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
      >
        <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
        Try Again
      </button>
    </div>
  );
}
