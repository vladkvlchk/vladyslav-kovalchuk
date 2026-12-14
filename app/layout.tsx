import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { site } from "@/data/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // The base of every relative address below.
  metadataBase: new URL(site.url),
  title: {
    default: `${site.author} — ${site.role}`,
    template: `%s — ${site.author}`,
  },
  description: site.description,
  // "./" is the address of the page that is rendered. So each page names itself
  // as the one address to index, whatever query string a visitor came with.
  alternates: { canonical: "./" },
  icons: {
    icon: "/me.png",
    apple: "/me.png",
  },
  // No title and no description here: each page then shows its own in a link
  // preview, not the ones of the home page.
  openGraph: {
    type: "website",
    siteName: site.author,
    url: "./",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark")}}catch(e){}})()`,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
