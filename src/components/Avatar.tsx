// Colored initial circle — child profile photos may come in a later phase.
const COLORS = [
  "bg-brand-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-violet-500",
  "bg-teal-500",
];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const color = COLORS[hashCode(name) % COLORS.length];
  const dim = size === "sm" ? "h-8 w-8 text-sm" : "h-11 w-11 text-lg";
  return (
    <span
      className={`inline-flex ${dim} shrink-0 items-center justify-center rounded-full ${color} font-bold text-white`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
