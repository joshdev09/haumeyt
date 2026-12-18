export default function Loading() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col gap-4 px-4 py-8">
      <div className="h-16 animate-pulse rounded-2xl bg-zinc-200/70" />
      <div className="h-44 animate-pulse rounded-3xl bg-zinc-200/60" />
      <div className="h-36 animate-pulse rounded-3xl bg-zinc-200/50" />
    </div>
  );
}
