import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/navigation";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: APP_NAME, short_name: APP_NAME, description: APP_TAGLINE,
    start_url: "/", scope: "/", display: "standalone",
    background_color: "#24443b", theme_color: "#24443b",
    icons: [
      { src: "/pwa/icon-192.png?v=b3", sizes: "192x192", type: "image/png" },
      { src: "/pwa/icon-512.png?v=b3", sizes: "512x512", type: "image/png" },
      { src: "/pwa/maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
