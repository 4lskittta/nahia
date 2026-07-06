import type { MetadataRoute } from "next";
import { getDictionary } from "@/lib/i18n";

const t = getDictionary();

// Makes the app installable ("Add to Home Screen") on parents' phones.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: t.common.appName,
    short_name: t.common.appName,
    description: t.landing.tagline,
    lang: "mn",
    start_url: "/",
    display: "standalone",
    background_color: "#fafaf9",
    theme_color: "#f97316",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
