import fs from "node:fs";
import path from "node:path";

import type { Metadata } from "next";

import {
  LandingFaq,
  LandingFeatures,
  LandingFinalCta,
  LandingFooter,
  LandingHero,
  LandingHowItWorks,
  LandingSpotlights,
  LandingPrinciples,
  type LandingImages,
} from "@/components/landing/landing-sections";
import { LandingSessionProvider } from "@/components/landing/landing-session";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { FAQ_ITEMS } from "@/lib/landing-content";

const TITLE = "My Finance, Personal Expense Tracker";
const DESCRIPTION =
  "Track income and expenses, organise spending into categories, and see clear monthly and yearly reports with My Finance.";
const OG_IMAGE_PATH = "/landing/og-image.png";

function getSiteUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

const SITE_URL = getSiteUrl();
// Absolute social image URLs need a site URL; omit them when it is not set.
const SOCIAL_IMAGE = SITE_URL ? `${SITE_URL}${OG_IMAGE_PATH}` : null;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  ...(SITE_URL
    ? {
        metadataBase: new URL(SITE_URL),
        alternates: { canonical: "/" },
      }
    : {}),
  openGraph: {
    type: "website",
    title: TITLE,
    description: DESCRIPTION,
    ...(SITE_URL ? { url: "/" } : {}),
    ...(SOCIAL_IMAGE
      ? {
          images: [
            {
              url: SOCIAL_IMAGE,
              width: 1200,
              height: 630,
              alt: "My Finance personal expense tracker",
            },
          ],
        }
      : {}),
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    ...(SOCIAL_IMAGE ? { images: [SOCIAL_IMAGE] } : {}),
  },
  robots: { index: true, follow: true },
};

/** Screenshots are supplied in public/landing/; missing files get a placeholder. */
function hasLandingImage(file: string): boolean {
  try {
    return fs.existsSync(path.join(process.cwd(), "public", "landing", file));
  } catch {
    return false;
  }
}

function getLandingImages(): LandingImages {
  return {
    dashboard: hasLandingImage("dashboard.png"),
    dashboardOverview: hasLandingImage("dashboard-overview.png"),
    reports: hasLandingImage("reports.png"),
    addTransaction: hasLandingImage("add-transaction.png"),
    addMultiple: hasLandingImage("add-multiple.png"),
  };
}

export default function LandingPage() {
  const images = getLandingImages();
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "My Finance",
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "My Finance",
    },
  ];

  return (
    <div data-landing className="min-h-dvh bg-surface">
      <a
        href="#main-content"
        className="focus-ring sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[60] focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
      >
        Skip to content
      </a>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <LandingSessionProvider>
        <LandingNavbar />
        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          <LandingHero images={images} />
          <LandingFeatures />
          <LandingSpotlights images={images} />
          <LandingHowItWorks />
          <LandingPrinciples />
          <LandingFaq />
          <LandingFinalCta />
        </main>
        <LandingFooter />
      </LandingSessionProvider>
    </div>
  );
}
