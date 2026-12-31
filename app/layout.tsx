import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import AuthGate from "@/components/auth/AuthGate";
import { APP_NAME, APP_TAGLINE } from "@/lib/navigation";
import { THEME_SCRIPT } from "@/lib/theme";
import { LAYOUT_SCRIPT } from "@/lib/layout";
import { PREFS_SCRIPT } from "@/lib/preferences";
import { launchSizes } from "@/lib/launchSizes";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Each page sets its own `title`; it's inserted into this template.
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: { apple: "/pwa/icon-180.png?v=b3" },
  appleWebApp: {
    capable: true, title: APP_NAME, statusBarStyle: "default",
    startupImage: launchSizes.map(([w,h,d]) => ({
      url: `/pwa/start-${w}-${h}-${d}.png?v=b3`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)`,
    })),
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the theme script may add data-theme before React loads.
    <html lang="en" className={geistSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + LAYOUT_SCRIPT + PREFS_SCRIPT }} />
      </head>
      <body>
        {/* AuthProvider tracks who is signed in; AuthGate shows the login page
            or the app shell (navigation) depending on that. */}
        <AuthProvider>
          <AuthGate>{children}</AuthGate>
        </AuthProvider>
      </body>
    </html>
  );
}
