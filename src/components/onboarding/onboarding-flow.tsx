"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import { completeOnboarding, updatePreferences } from "@/lib/api/auth";
import { getCategories } from "@/lib/api/dashboard";
import type { AuthUser, Category, DateFormat } from "@/lib/api/types";
import {
  isUnauthorizedError,
  mapOnboardingError,
  mapPreferencesError,
} from "@/lib/auth/errors";
import {
  getRegionName,
  type CurrencyOption,
  type RegionOption,
} from "@/lib/currencies";
import {
  clearCategoryDraft,
  parseOnboardingStep,
  readCategoryDraft,
  writeCategoryDraft,
  type OnboardingStep,
} from "@/lib/onboarding";

import { CategorySelection } from "./category-selection";
import { CurrencySelector } from "./currency-selector";
import { DateFormatSelector } from "./date-format-selector";
import { OnboardingLayout } from "./onboarding-layout";
import { OnboardingReview } from "./onboarding-review";
import { RegionSelector } from "./region-selector";
import { StepHeading } from "./step-heading";

const CATEGORIES_LOAD_ERROR =
  "We couldn't load your categories right now. Check your connection and try again.";

interface OnboardingFlowProps {
  /** Signed-in user with any previously saved preferences. */
  user: AuthUser;
  /** Real user categories fetched on the server, or null to load on the client. */
  initialCategories: Category[] | null;
  currencies: CurrencyOption[];
  regions: RegionOption[];
  /** Locale-based hints; only pre-filled when the user has no saved preference. */
  suggestedCurrency: string | null;
  suggestedRegion: string | null;
  initialStep: OnboardingStep;
}

/**
 * Three-step onboarding orchestrator.
 *
 * Persistence model:
 *   - Step 1 "Continue" saves currency, country/region and date format to the
 *     backend (`PATCH /users/me/preferences`) before advancing. Returning to
 *     step 1 and saving again updates the same record.
 *   - Category edits are a UI draft in `sessionStorage` until "Finish setup",
 *     which calls `POST /onboarding/complete` to save all preferences, remove
 *     deselected categories and mark onboarding complete in one transaction.
 *   - The current step lives in `?step=` (pushState, so browser Back/Forward
 *     move between steps and a refresh restores the step).
 *   - Any failed request keeps the entered values so the user can retry.
 */
export function OnboardingFlow({
  user,
  initialCategories,
  currencies,
  regions,
  suggestedCurrency,
  suggestedRegion,
  initialStep,
}: OnboardingFlowProps) {
  const router = useRouter();

  const hasSavedPreferences = user.currency !== null;

  /* ----------------------------- Preferences ----------------------------- */

  const initialCurrency = useMemo(() => {
    const candidate = user.currency ?? suggestedCurrency ?? "USD";
    return currencies.some((option) => option.code === candidate)
      ? candidate
      : (currencies[0]?.code ?? "USD");
  }, [user.currency, suggestedCurrency, currencies]);

  const [currency, setCurrency] = useState<string>(initialCurrency);
  const [countryCode, setCountryCode] = useState<string | null>(
    hasSavedPreferences ? user.countryCode : (suggestedRegion ?? null),
  );
  const [dateFormat, setDateFormat] = useState<DateFormat>(user.dateFormat);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  const selectedCurrency = useMemo(
    () => currencies.find((option) => option.code === currency) ?? null,
    [currencies, currency],
  );

  const suggestionApplied =
    !hasSavedPreferences && suggestedCurrency !== null && currency === suggestedCurrency;
  const currencyHint = suggestionApplied
    ? "This will be your primary currency for recording and viewing transactions. We suggested one for your region—you can choose any currency."
    : "This will be your primary currency for recording and viewing transactions.";

  /* ------------------------------ Categories ----------------------------- */

  const [categories, setCategories] = useState<Category[] | null>(initialCategories);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialCategories ? initialCategories.map((category) => category.id) : [],
  );
  const [draftLoaded, setDraftLoaded] = useState(false);

  // Restore the category draft (or default to all selected) once categories
  // are available. Deferred to a task so the effect never updates state
  // synchronously during render commit.
  useEffect(() => {
    if (!categories) return;
    const timer = window.setTimeout(() => {
      const validIds = new Set(categories.map((category) => category.id));
      const draft = readCategoryDraft(user.id);
      setSelectedIds(
        draft
          ? draft.filter((id) => validIds.has(id))
          : categories.map((category) => category.id),
      );
      setDraftLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [categories, user.id]);

  // Persist category toggles as a draft while moving between steps.
  useEffect(() => {
    if (!draftLoaded) return;
    writeCategoryDraft(user.id, selectedIds);
  }, [draftLoaded, selectedIds, user.id]);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const result = await getCategories();
      setCategories(result.categories);
    } catch (error) {
      if (isUnauthorizedError(error)) {
        router.replace("/login?reason=expired");
        return;
      }
      setCategoriesError(CATEGORIES_LOAD_ERROR);
    } finally {
      setCategoriesLoading(false);
    }
  }, [router]);

  // If the server could not preload categories, fetch them on the client.
  useEffect(() => {
    if (initialCategories) return;
    const timer = window.setTimeout(() => {
      void loadCategories();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialCategories, loadCategories]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedIncomeCount = useMemo(
    () =>
      (categories ?? []).filter(
        (category) => category.type === "INCOME" && selectedSet.has(category.id),
      ).length,
    [categories, selectedSet],
  );
  const selectedExpenseCount = useMemo(
    () =>
      (categories ?? []).filter(
        (category) => category.type === "EXPENSE" && selectedSet.has(category.id),
      ).length,
    [categories, selectedSet],
  );

  function toggleCategory(categoryId: string) {
    setSelectedIds((current) =>
      current.includes(categoryId)
        ? current.filter((id) => id !== categoryId)
        : [...current, categoryId],
    );
  }

  /* -------------------------------- Steps -------------------------------- */

  const [step, setStep] = useState<OnboardingStep>(() => {
    if (!user.currency) return 1;
    if (initialStep === 3 && initialCategories === null) return 2;
    return initialStep;
  });

  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasMountedRef = useRef(false);
  const preferencesSavedRef = useRef(hasSavedPreferences);

  function navigateToStep(next: OnboardingStep) {
    try {
      const url = new URL(window.location.href);
      if (next === 1) {
        url.searchParams.delete("step");
      } else {
        url.searchParams.set("step", String(next));
      }
      window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // History updates are best-effort; the step still changes in memory.
    }
    setStep(next);
  }

  // Browser Back/Forward between steps restores the step from `?step=`.
  useEffect(() => {
    function handlePopState() {
      const parsed =
        parseOnboardingStep(new URLSearchParams(window.location.search).get("step")) ?? 1;
      if (parsed > 1 && !preferencesSavedRef.current) return;
      setStep(parsed);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Move focus to the new step heading and bring it into view after step changes.
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    const heading = headingRef.current;
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start" });
  }, [step]);

  /* ------------------------------- Actions ------------------------------- */

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPreferences || completing) return;

    if (step === 1) {
      if (!selectedCurrency) {
        setPreferencesError("Choose a currency to continue.");
        return;
      }
      setPreferencesError(null);
      setSavingPreferences(true);
      try {
        await updatePreferences({ currency, countryCode, dateFormat });
        preferencesSavedRef.current = true;
        setSavingPreferences(false);
        navigateToStep(2);
      } catch (error) {
        const friendly = mapPreferencesError(error);
        if (friendly.sessionExpired) {
          router.replace("/login?reason=expired");
          return;
        }
        setPreferencesError(friendly.message);
        setSavingPreferences(false);
      }
      return;
    }

    if (step === 2) {
      if (!categories) return;
      navigateToStep(3);
      return;
    }

    // Step 3: save everything and finish in one atomic backend transaction.
    if (!selectedCurrency) {
      navigateToStep(1);
      setPreferencesError("Choose a currency to continue.");
      return;
    }
    setCompleteError(null);
    setCompleting(true);
    try {
      const removeCategoryIds = (categories ?? [])
        .filter((category) => !selectedSet.has(category.id))
        .map((category) => category.id);
      await completeOnboarding({
        currency,
        countryCode,
        dateFormat,
        removeCategoryIds,
      });
      clearCategoryDraft(user.id);
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      const friendly = mapOnboardingError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      setCompleteError(friendly.message);
      setCompleting(false);
    }
  }

  /* ------------------------------- Render -------------------------------- */

  const categoriesUnavailable = categories === null;
  const showCategoriesLoading =
    categoriesUnavailable && (categoriesLoading || categoriesError === null);

  return (
    <OnboardingLayout step={step}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col">
        <div className="flex-1">
          {step === 1 ? (
            <>
              <StepHeading
                headingRef={headingRef}
                title="Let's personalize your finances"
                description="Choose a few preferences to make My Finance work the way you expect."
              />

              {preferencesError ? (
                <FormAlert
                  tone="error"
                  title="Couldn't save your preferences"
                  description={preferencesError}
                  className="mt-6"
                />
              ) : null}

              <div className="mt-6 space-y-5">
                <CurrencySelector
                  id="onboarding-currency"
                  label="Which currency do you use?"
                  hint={currencyHint}
                  value={currency}
                  onChange={(code) => {
                    setCurrency(code);
                    if (preferencesError) setPreferencesError(null);
                  }}
                  currencies={currencies}
                  disabled={savingPreferences}
                />

                <div className="grid gap-5 sm:grid-cols-2">
                  <RegionSelector
                    id="onboarding-region"
                    value={countryCode}
                    onChange={(value) => {
                      setCountryCode(value);
                      if (preferencesError) setPreferencesError(null);
                    }}
                    regions={regions}
                    disabled={savingPreferences}
                  />
                  <DateFormatSelector
                    id="onboarding-date-format"
                    value={dateFormat}
                    onChange={(value) => {
                      setDateFormat(value);
                      if (preferencesError) setPreferencesError(null);
                    }}
                    disabled={savingPreferences}
                  />
                </div>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <StepHeading
                headingRef={headingRef}
                title="Organize your transactions"
                description="We've prepared some useful categories to help you get started."
              />

              <div className="mt-6">
                {categories ? (
                  <>
                    <p className="text-[13px] leading-relaxed text-ink-secondary">
                      Keep the categories that fit how you manage money. Categories you
                      deselect are removed from your account when you finish setup.
                    </p>
                    <div className="mt-5">
                      <CategorySelection
                        categories={categories}
                        selectedIds={selectedSet}
                        onToggle={toggleCategory}
                      />
                    </div>
                  </>
                ) : showCategoriesLoading ? (
                  <div
                    role="status"
                    className="flex items-center gap-2.5 rounded-control border border-line bg-subtle px-4 py-5 text-sm text-ink-secondary"
                  >
                    <Spinner />
                    Loading your categories…
                  </div>
                ) : (
                  <div className="rounded-control border border-line bg-subtle p-4">
                    <FormAlert
                      tone="error"
                      title="Couldn't load your categories"
                      description={categoriesError ?? CATEGORIES_LOAD_ERROR}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={categoriesLoading}
                      onClick={() => void loadCategories()}
                      className="mt-3 font-semibold"
                    >
                      {categoriesLoading ? <Spinner /> : <RefreshCw className="size-4" aria-hidden="true" />}
                      Try again
                    </Button>
                  </div>
                )}
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <StepHeading
                headingRef={headingRef}
                title="You're almost ready"
                description="Review your preferences before entering your dashboard."
              />

              {completeError ? (
                <FormAlert
                  tone="error"
                  title="Couldn't finish setup"
                  description={completeError}
                  className="mt-6"
                />
              ) : null}

              <div className="mt-6">
                <OnboardingReview
                  currency={selectedCurrency}
                  regionCode={countryCode}
                  regionName={getRegionName(countryCode, regions)}
                  dateFormat={dateFormat}
                  selectedIncomeCount={selectedIncomeCount}
                  selectedExpenseCount={selectedExpenseCount}
                  onEditPreferences={() => navigateToStep(1)}
                  onEditCategories={() => navigateToStep(2)}
                  disabled={completing}
                />
              </div>
            </>
          ) : null}
        </div>

        {/* Navigation controls — pinned to the bottom of the card on desktop. */}
        {step === 1 ? (
          <div className="mt-8 flex sm:justify-end">
            <Button
              type="submit"
              disabled={savingPreferences}
              aria-busy={savingPreferences || undefined}
              className="w-full font-semibold sm:w-auto sm:min-w-36"
            >
              {savingPreferences ? (
                <>
                  <Spinner />
                  Saving…
                </>
              ) : (
                "Continue"
              )}
            </Button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigateToStep(1)}
              className="w-full font-semibold sm:w-auto sm:min-w-28"
            >
              Back
            </Button>
            <Button
              type="submit"
              disabled={categories === null || !draftLoaded}
              className="w-full font-semibold sm:w-auto sm:min-w-36"
            >
              Continue
            </Button>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="mt-8 flex flex-col gap-3">
            <Button
              type="submit"
              disabled={completing || savingPreferences || !draftLoaded}
              aria-busy={completing || undefined}
              className="w-full font-semibold"
            >
              {completing ? (
                <>
                  <Spinner />
                  Finishing setup…
                </>
              ) : (
                "Finish setup"
              )}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={completing}
              onClick={() => navigateToStep(2)}
              className="w-full font-semibold"
            >
              Back
            </Button>
          </div>
        ) : null}
      </form>
    </OnboardingLayout>
  );
}
