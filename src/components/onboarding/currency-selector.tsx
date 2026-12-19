"use client";

import { Check, ChevronDown, Globe } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { Flag } from "@/components/ui/flag";
import { errorInputClassName, Field, inputClassName } from "@/components/ui/field";
import { formatCurrencyLabel, type CurrencyOption } from "@/lib/currencies";
import { cn } from "@/lib/utils";

interface CurrencySelectorProps {
  id?: string;
  label?: string;
  hint?: ReactNode;
  value: string;
  onChange: (code: string) => void;
  currencies: CurrencyOption[];
  error?: string;
  disabled?: boolean;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function filterCurrencies(currencies: CurrencyOption[], term: string): CurrencyOption[] {
  const normalized = normalizeSearch(term);
  if (!normalized) return currencies;
  return currencies.filter(
    (option) =>
      normalizeSearch(option.code).includes(normalized) ||
      normalizeSearch(option.name).includes(normalized) ||
      normalizeSearch(option.symbol).includes(normalized),
  );
}

/**
 * Searchable currency combobox (ARIA 1.2 combobox pattern).
 *
 * - Closed: the input displays the selected currency as
 *   `CODE — Name (Symbol)` with its FlagCDN flag (or a neutral globe for
 *   shared currencies), so the current selection is always visible.
 * - Open: compact single-line rows show flag, name, ISO code and symbol;
 *   typing filters by name, code or symbol; the selected option is marked
 *   with a check and a soft green background.
 * - Keyboard: focus/click/Arrow keys open the list; ArrowUp/ArrowDown/Home/End
 *   move the active option; Enter selects; Escape closes without changing the
 *   selection; Tab closes and moves on. The active option is announced through
 *   `aria-activedescendant`.
 */
export function CurrencySelector({
  id = "primary-currency",
  label = "Which currency do you use?",
  hint,
  value,
  onChange,
  currencies,
  error,
  disabled = false,
}: CurrencySelectorProps) {
  const reactId = useId();
  const listboxId = `currency-listbox-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const optionId = (code: string) => `${listboxId}-option-${code}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeCode, setActiveCode] = useState<string | null>(null);

  const isExpanded = open && !disabled;
  const selected = useMemo(
    () => currencies.find((option) => option.code === value) ?? null,
    [currencies, value],
  );
  const filtered = useMemo(() => filterCurrencies(currencies, query), [currencies, query]);
  const activeOption = isExpanded
    ? (filtered.find((option) => option.code === activeCode) ?? null)
    : null;
  const activeOptionId = activeOption ? optionId(activeOption.code) : undefined;

  function closeList() {
    setOpen(false);
    setQuery("");
    setActiveCode(null);
  }

  function openList() {
    if (disabled) return;
    setOpen(true);
    setQuery("");
    setActiveCode(selected?.code ?? currencies[0]?.code ?? null);
  }

  function selectOption(option: CurrencyOption) {
    onChange(option.code);
    setOpen(false);
    setQuery("");
    setActiveCode(null);
  }

  function moveActive(delta: 1 | -1) {
    if (filtered.length === 0) {
      setActiveCode(null);
      return;
    }
    const currentIndex = filtered.findIndex((option) => option.code === activeCode);
    let nextIndex: number;
    if (currentIndex === -1) {
      nextIndex = delta === 1 ? 0 : filtered.length - 1;
    } else {
      nextIndex = (currentIndex + delta + filtered.length) % filtered.length;
    }
    setActiveCode(filtered[nextIndex].code);
  }

  // Close when pointer interaction happens outside the combobox.
  useEffect(() => {
    if (!isExpanded) return;
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
        setActiveCode(null);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isExpanded]);

  // Keep the keyboard-active option visible while arrowing through the list.
  useEffect(() => {
    if (!isExpanded || !activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [isExpanded, activeOptionId]);

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextQuery = event.target.value;
    setOpen(true);
    setQuery(nextQuery);
    const matches = filterCurrencies(currencies, nextQuery);
    setActiveCode(matches[0]?.code ?? null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    if (!isExpanded) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openList();
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (event.key.trim() === "") return;
        setOpen(true);
        setQuery(event.key);
        const matches = filterCurrencies(currencies, event.key);
        setActiveCode(matches[0]?.code ?? null);
      }
      return;
    }

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(-1);
        break;
      case "Home":
        event.preventDefault();
        setActiveCode(filtered[0]?.code ?? null);
        break;
      case "End":
        event.preventDefault();
        setActiveCode(filtered[filtered.length - 1]?.code ?? null);
        break;
      case "Enter": {
        event.preventDefault();
        const option = filtered.find((item) => item.code === activeCode) ?? filtered[0];
        if (option) selectOption(option);
        break;
      }
      case "Escape":
        event.preventDefault();
        closeList();
        break;
      case "Tab":
        closeList();
        break;
      default:
        break;
    }
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    const nextTarget = event.relatedTarget as Node | null;
    if (!rootRef.current?.contains(nextTarget)) {
      closeList();
    }
  }

  const inputValue = isExpanded ? query : selected ? formatCurrencyLabel(selected) : "";
  // While browsing, preview the flag of the keyboard-active currency.
  const previewFlagCode = isExpanded
    ? (activeOption?.flagCode ?? (!query ? (selected?.flagCode ?? null) : null))
    : (selected?.flagCode ?? null);

  return (
    <Field id={id} label={label} hint={hint} error={error}>
      {(control) => (
        <div ref={rootRef} className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 flex h-[15px] w-5 -translate-y-1/2 items-center justify-center overflow-hidden rounded-[3px] border border-line bg-subtle"
          >
            {previewFlagCode ? (
              <Flag code={previewFlagCode} />
            ) : (
              <Globe className="size-3 text-ink-secondary" />
            )}
          </span>

          <input
            {...control}
            type="text"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={isExpanded}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Search by currency name or code"
            value={inputValue}
            disabled={disabled}
            onChange={handleInputChange}
            onFocus={() => {
              if (!isExpanded) openList();
            }}
            onClick={() => {
              if (!isExpanded) openList();
            }}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            className={cn(inputClassName, "pl-10 pr-10", error && errorInputClassName)}
          />
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary transition-transform duration-150",
              isExpanded && "rotate-180",
            )}
          />

          {isExpanded ? (
            <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-control border border-line bg-surface shadow-popover">
              <ul
                id={listboxId}
                role="listbox"
                aria-label="Currencies"
                onMouseDown={(event) => event.preventDefault()}
                className="max-h-56 overflow-y-auto p-1"
              >
                {filtered.length > 0 ? (
                  filtered.map((option) => {
                    const isSelected = option.code === value;
                    const isActive = option.code === activeCode;
                    return (
                      <li
                        key={option.code}
                        id={optionId(option.code)}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => selectOption(option)}
                        onMouseEnter={() => setActiveCode(option.code)}
                        className={cn(
                          "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 sm:min-h-8",
                          isSelected && "bg-brand-soft",
                          isActive && !isSelected && "bg-subtle-strong",
                          isActive && isSelected && "ring-1 ring-inset ring-brand/40",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-4 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[3px] border border-line bg-subtle"
                        >
                          {option.flagCode ? (
                            <Flag code={option.flagCode} />
                          ) : (
                            <Globe className="size-3 text-ink-secondary" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                          {option.name}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-[11px] text-ink-secondary">
                          <span className="font-medium">{option.code}</span> · {option.symbol}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-4 shrink-0 items-center justify-center rounded-full",
                            isSelected ? "bg-brand text-on-brand" : "text-transparent",
                          )}
                        >
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      </li>
                    );
                  })
                ) : (
                  <li role="presentation" className="px-2.5 py-2.5 text-[13px] text-ink-secondary">
                    <span role="status">
                      No currencies match &ldquo;{query.trim()}&rdquo;. Try a different name or code.
                    </span>
                  </li>
                )}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Field>
  );
}
