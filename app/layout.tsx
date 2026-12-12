import type { Metadata } from "next"
import { DM_Sans, Figtree, Geist, Geist_Mono, Manrope, Outfit, Plus_Jakarta_Sans, Poppins, Space_Grotesk } from "next/font/google"

import "./globals.css"
import "./md.css"
import "./prefs.css"
import { THEME_SCRIPT } from "@/components/md/theme"
import { ToastProvider } from "@/components/md/toast"

// Plus Jakarta Sans: the approved free look-alike of the reference's font.
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })
// The other fonts a user may pick in Settings › General. Not preloaded: a font
// file downloads only when a page uses it (prefs.css, data-font on <html>).
const geist = Geist({ variable: "--font-geist", subsets: ["latin"], preload: false })
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], preload: false })
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], preload: false })
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"], preload: false })
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], preload: false })
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], preload: false })
const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], preload: false })
const FONT_VARS = [jakarta, geistMono, geist, dmSans, manrope, poppins, outfit, figtree, spaceGrotesk].map((f) => f.variable).join(" ")

export const metadata: Metadata = {
  title: { default: "MasterDB", template: "%s · MasterDB" },
  description: "Norden Capital contact database",
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The user's own look (data-theme, data-template…) is set before paint by THEME_SCRIPT.
    <html lang="en" className={FONT_VARS} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}
