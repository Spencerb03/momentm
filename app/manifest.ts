import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/navigation";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: APP_NAME, short_name: APP_NAME, description: APP_TAGLINE,
    start_url: "/", scope: "/", display: "standalone",
    background_color: "#f6f7f9", theme_color: "#ffffff",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
