import { type InputHTMLAttributes, type SelectHTMLAttributes } from "react";

/** Labeled text input. `text-base` (16px) prevents iOS zoom-on-focus. */
export function Field({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex w-full flex-col gap-1.5">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <input
        className={[
          "h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-base",
          "outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200",
          className,
        ].join(" ")}
        {...props}
      />
    </label>
  );
}

/** Labeled select, styled to match Field. */
export function SelectField({
  label,
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="flex w-full flex-col gap-1.5">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <select
        className={[
          "h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-base",
          "outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200",
          className,
        ].join(" ")}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}
