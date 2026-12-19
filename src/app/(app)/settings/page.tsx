import type { Metadata } from "next";

import { SettingsPreferencesForm } from "@/components/settings/settings-preferences-form";
import { cardClassName } from "@/components/ui/card";
import { requireCompletedUser } from "@/lib/auth/server";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Settings" };

/**
 * Settings: read-only account summary plus editable financial preferences
 * backed by `PATCH /api/v1/users/me/preferences`.
 */
export default async function SettingsPage() {
  const user = await requireCompletedUser();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-8">
          Settings
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Manage your profile and financial preferences.
        </p>
      </header>

      <section aria-labelledby="settings-profile-heading" className={cn(cardClassName, "p-5 sm:p-6")}>
        <h2 id="settings-profile-heading" className="text-base font-semibold text-ink">
          Profile
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          The details associated with your account.
        </p>
        <dl className="mt-4 divide-y divide-line rounded-control border border-line">
          <div className="flex flex-col gap-0.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <dt className="text-[13px] text-ink-secondary">Full name</dt>
            <dd className="break-words text-sm font-medium text-ink sm:text-right">
              {user.name}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <dt className="text-[13px] text-ink-secondary">Email</dt>
            <dd className="break-words text-sm font-medium text-ink sm:text-right">
              {user.email}
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="settings-preferences-heading"
        className={cn(cardClassName, "p-5 sm:p-6")}
      >
        <h2 id="settings-preferences-heading" className="text-base font-semibold text-ink">
          Financial preferences
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Choose how amounts and dates are recorded and displayed across My Finance.
        </p>
        <div className="mt-5">
          <SettingsPreferencesForm
            user={{
              currency: user.currency,
              countryCode: user.countryCode,
              dateFormat: user.dateFormat,
            }}
          />
        </div>
      </section>
    </div>
  );
}
