import type { Metadata } from "next";
import { headers } from "next/headers";

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import {
  getServerCategories,
  requireOnboardingUser,
} from "@/lib/auth/server";
import {
  getCurrencyOptions,
  getRegionOptions,
  parseAcceptLanguage,
  suggestCurrencyFromLanguageTag,
  suggestRegionFromLanguageTag,
} from "@/lib/currencies";
import { parseOnboardingStep } from "@/lib/onboarding";

export const instant = false;

export const metadata: Metadata = { title: "Get started" };

interface OnboardingPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * First-time onboarding (`/onboarding`). Signed-out visitors are redirected
 * to `/login`; users who already completed onboarding go to `/dashboard`.
 * Reading the session, categories, `Accept-Language` and `?step=` all happen
 * at request time on the server.
 */
export default async function OnboardingPage({ searchParams }: OnboardingPageProps) {
  const [user, categories, headerList, params] = await Promise.all([
    requireOnboardingUser(),
    getServerCategories(),
    headers(),
    searchParams,
  ]);

  const languageTag = parseAcceptLanguage(headerList.get("accept-language"));
  const suggestedRegion = suggestRegionFromLanguageTag(languageTag);
  const suggestedCurrency = suggestCurrencyFromLanguageTag(languageTag);
  const initialStep = parseOnboardingStep(params.step) ?? 1;

  return (
    <OnboardingFlow
      user={user}
      initialCategories={categories}
      currencies={getCurrencyOptions()}
      regions={getRegionOptions()}
      suggestedCurrency={suggestedCurrency}
      suggestedRegion={suggestedRegion}
      initialStep={initialStep}
    />
  );
}
