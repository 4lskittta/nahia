// Skeleton of the parent timeline — perceived speed on slow connections.
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-md animate-pulse space-y-4 p-4">
      <div className="h-12 rounded-xl bg-stone-200/80" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-12 rounded-2xl bg-stone-200/80" />
        <div className="h-12 rounded-2xl bg-stone-200/80" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-40 rounded-2xl bg-stone-200/80" />
      ))}
    </div>
  );
}
