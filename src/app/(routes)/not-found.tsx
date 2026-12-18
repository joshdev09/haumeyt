import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-700">
        <Compass className="h-6 w-6" strokeWidth={1.5} />
      </span>
      <h1 className="text-xl font-bold text-zinc-950">Page not found</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Looks like this campus corner does not exist on HAUmeyt yet.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#7B1113] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#610d0f]"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
        Back to HAUmeyt Feed
      </Link>
    </div>
  );
}
