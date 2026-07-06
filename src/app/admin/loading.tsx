// Skeleton of the admin dashboard — avoids the blank flash while data loads.
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-md animate-pulse space-y-4 p-4">
      <div className="h-12 rounded-xl bg-stone-200/80" />
      <div className="h-14 rounded-2xl bg-stone-200/80" />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-14 rounded-xl bg-stone-200/80" />
      ))}
    </div>
  );
}
