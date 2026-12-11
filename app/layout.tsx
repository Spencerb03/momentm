import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import AuthGate from "@/components/auth/AuthGate";
import { APP_NAME, APP_TAGLINE } from "@/lib/navigation";
import { THEME_SCRIPT } from "@/lib/theme";
import { LAYOUT_SCRIPT } from "@/lib/layout";
import { PREFS_SCRIPT } from "@/lib/preferences";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Each page sets its own `title`; it's inserted into this template.
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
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
