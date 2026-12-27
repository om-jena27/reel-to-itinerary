import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reel to Itinerary — AI Travel Planner",
  description:
    "Paste any Instagram reel, YouTube video, or travel photo link — AI identifies the place and builds a day-wise itinerary with budget and Google Maps links.",
  openGraph: {
    title: "Reel to Itinerary — AI Travel Planner",
    description:
      "Turn any travel reel or screenshot into a day-wise itinerary with budget, how to reach, best time, and Maps links.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Reel to Itinerary — AI Travel Planner",
    description:
      "Turn any travel reel or screenshot into a day-wise itinerary with budget and Maps links.",
  },
};

export const viewport: Viewport = {
  themeColor: "#070a14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="relative min-h-screen overflow-x-hidden antialiased selection:bg-marigold/30 selection:text-white">
        {/* Ambient aurora backdrop orbs */}
        <div
          aria-hidden="true"
          className="no-print pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div className="animate-float-slow absolute -left-24 -top-24 h-[30rem] w-[30rem] rounded-full bg-sky-400/22 blur-[115px]" />
          <div className="animate-float-slower absolute -right-28 top-12 h-[28rem] w-[28rem] rounded-full bg-indigo-400/22 blur-[115px]" />
          <div className="animate-float-slow absolute bottom-[-8rem] left-1/3 h-[24rem] w-[24rem] rounded-full bg-teal-300/14 blur-[120px]" />
        </div>
        <div aria-hidden="true" className="no-print noise-overlay" />
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
