"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

import { CurrencySelector } from "@/components/onboarding/currency-selector";
import { DateFormatSelector } from "@/components/onboarding/date-format-selector";
import { RegionSelector } from "@/components/onboarding/region-selector";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { updatePreferences } from "@/lib/api/auth";
import type { AuthUser, DateFormat } from "@/lib/api/types";
import { mapPreferencesError } from "@/lib/auth/errors";
import { getCurrencyOptions, getRegionOptions } from "@/lib/currencies";

interface SettingsPreferencesFormProps {
  user: Pick<AuthUser, "currency" | "countryCode" | "dateFormat">;
}

interface PreferenceValues {
  currency: string;
  countryCode: string | null;
  dateFormat: DateFormat;
}

/**
 * Editable financial preferences in Settings. Reuses the onboarding selectors
 * and persists through `PATCH /api/v1/users/me/preferences`. Leaving the page
 * without saving keeps the previously stored values; a failed save keeps the
 * unsaved inputs so the user can retry.
 */
export function SettingsPreferencesForm({ user }: SettingsPreferencesFormProps) {
  const router = useRouter();
  const { notify } = useToast();
  const currencies = useMemo(() => getCurrencyOptions(), []);
  const regions = useMemo(() => getRegionOptions(), []);

  const initialValues = useMemo<PreferenceValues>(() => {
    const candidate = user.currency ?? "USD";
    const currency = currencies.some((option) => option.code === candidate)
      ? candidate
      : (currencies[0]?.code ?? "USD");
    return {
      currency,
      countryCode: user.countryCode,
      dateFormat: user.dateFormat,
    };
  }, [currencies, user.currency, user.countryCode, user.dateFormat]);

  const [savedValues, setSavedValues] = useState<PreferenceValues>(initialValues);
  const [currency, setCurrency] = useState(initialValues.currency);
  const [countryCode, setCountryCode] = useState<string | null>(
    initialValues.countryCode,
  );
  const [dateFormat, setDateFormat] = useState<DateFormat>(initialValues.dateFormat);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isDirty =
    currency !== savedValues.currency ||
    countryCode !== savedValues.countryCode ||
    dateFormat !== savedValues.dateFormat;

  const selectedCurrency = useMemo(
    () => currencies.find((option) => option.code === currency) ?? null,
    [currencies, currency],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !isDirty) return;

    if (!selectedCurrency) {
      setError("Choose a currency to save your preferences.");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await updatePreferences({ currency, countryCode, dateFormat });
      setSavedValues({ currency, countryCode, dateFormat });
      setSaving(false);
      notify("Preferences saved", {
        tone: "success",
        description: "Your financial preferences have been updated.",
      });
      router.refresh();
    } catch (caught) {
      const friendly = mapPreferencesError(caught);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      setError(friendly.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {error ? (
        <FormAlert
          tone="error"
          title="Couldn't save your preferences"
          description={error}
          className="mb-5"
        />
      ) : null}

      <div className="space-y-5">
        <CurrencySelector
          id="settings-currency"
          label="Primary currency"
          hint="This is the currency used for recording and viewing transactions. Changing it does not convert existing amounts."
          value={currency}
          onChange={(code) => {
            setCurrency(code);
            if (error) setError(null);
          }}
          currencies={currencies}
          disabled={saving}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <RegionSelector
            id="settings-region"
            value={countryCode}
            onChange={(value) => {
              setCountryCode(value);
              if (error) setError(null);
            }}
            regions={regions}
            disabled={saving}
          />
          <DateFormatSelector
            id="settings-date-format"
            value={dateFormat}
            onChange={(value) => {
              setDateFormat(value);
              if (error) setError(null);
            }}
            disabled={saving}
          />
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-ink-secondary" aria-live="polite">
          {isDirty ? "You have unsaved changes." : "All changes are saved."}
        </p>
        <Button
          type="submit"
          disabled={saving || !isDirty}
          aria-busy={saving || undefined}
          className="w-full font-semibold sm:w-auto sm:min-w-36"
        >
          {saving ? (
            <>
              <Spinner />
              Saving…
            </>
          ) : (
            "Save changes"
          )}
        </Button>
      </div>
    </form>
  );
}
