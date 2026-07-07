"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

/** Auto-dismissing success pill; clears its trigger query-param on hide. */
export function Toast({ text }: { text: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [show, setShow] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShow(false);
      router.replace(pathname); // drop ?saved=1 so refreshes don't re-toast
    }, 2500);
    return () => clearTimeout(timer);
  }, [router, pathname]);

  if (!show) return null;
  return (
    <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-stone-900/90 px-4 py-2 text-sm font-medium text-white">
      ✓ {text}
    </div>
  );
}
