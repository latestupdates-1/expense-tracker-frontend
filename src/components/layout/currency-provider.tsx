"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import {
  createCurrencyFormatter,
  type CurrencyFormatter,
} from "@/lib/currency";

const CurrencyContext = createContext<CurrencyFormatter | null>(null);

interface CurrencyProviderProps {
  /** The signed-in user's saved ISO 4217 currency code (null falls back to USD). */
  currency: string | null;
  children: ReactNode;
}

/**
 * Provides currency formatting bound to the signed-in user's saved currency.
 * Mounted by the protected app shell, so every dashboard amount, input prefix
 * and chart axis uses the same currency.
 */
export function CurrencyProvider({ currency, children }: CurrencyProviderProps) {
  const value = useMemo(() => createCurrencyFormatter(currency), [currency]);
  return (
    <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyFormatter {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error("useCurrency must be used inside <CurrencyProvider>.");
  }
  return context;
}
