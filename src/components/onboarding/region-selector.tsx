"use client";

import { Check, ChevronDown, Globe, X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
} from "react";

import { Flag } from "@/components/ui/flag";
import { errorInputClassName, Field, inputClassName } from "@/components/ui/field";
import type { RegionOption } from "@/lib/currencies";
import { cn } from "@/lib/utils";

const DEFAULT_HINT = "Optional. You can change this anytime in Settings.";

/** Sentinel key for the "Not specified" option (clears the selection). */
const NONE_KEY = "__none__";

interface RegionSelectorProps {
  id?: string;
  label?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  regions: RegionOption[];
  error?: string;
  hint?: string;
  disabled?: boolean;
  optional?: boolean;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function filterRegions(regions: RegionOption[], term: string): RegionOption[] {
  const normalized = normalizeSearch(term);
  if (!normalized) return regions;
  return regions.filter(
    (region) =>
      normalizeSearch(region.code).includes(normalized) ||
      normalizeSearch(region.name).includes(normalized),
  );
}

/**
 * Optional country/region combobox over the full ISO 3166-1 alpha-2 list,
 * with FlagCDN flag icons beside each country in the field and options.
 *
 * - Closed: shows the selected country's flag and name, or a globe/placeholder
 *   when nothing is selected. A clear button and a "Not specified" option both
 *   reset the optional value.
 * - Open: typing filters by country name or code; keywords are matched without
 *   case or diacritics.
 * - Keyboard: Arrow keys open/move, Home/End jump, Enter selects, Escape closes
 *   without changing the selection, Tab closes and moves on. The active option
 *   is announced via `aria-activedescendant`.
 */
export function RegionSelector({
  id = "preferred-region",
  label = "Country or region",
  value,
  onChange,
  regions,
  error,
  hint = DEFAULT_HINT,
  disabled = false,
  optional = true,
}: RegionSelectorProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const listboxId = `region-listbox-${reactId}`;
  const noneOptionId = `${listboxId}-none`;
  const optionId = (code: string) => `${listboxId}-option-${code}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const isExpanded = open && !disabled;
  const selected = useMemo(
    () => regions.find((region) => region.code === value) ?? null,
    [regions, value],
  );
  const filtered = useMemo(() => filterRegions(regions, query), [regions, query]);
  const showNoneOption = query.trim().length === 0;
  const hasClearButton = value !== null && !disabled;

  const activeRegion = useMemo(
    () =>
      isExpanded && activeKey && activeKey !== NONE_KEY
        ? (filtered.find((region) => region.code === activeKey) ?? null)
        : null,
    [isExpanded, activeKey, filtered],
  );
  const activeIsNone = isExpanded && showNoneOption && activeKey === NONE_KEY;
  const activeOptionId = activeRegion
    ? optionId(activeRegion.code)
    : activeIsNone
      ? noneOptionId
      : undefined;

  const navigableKeys = useMemo(() => {
    const keys = filtered.map((region) => region.code);
    return showNoneOption ? [NONE_KEY, ...keys] : keys;
  }, [filtered, showNoneOption]);

  function closeList() {
    setOpen(false);
    setQuery("");
    setActiveKey(null);
  }

  function openList() {
    if (disabled) return;
    setOpen(true);
    setQuery("");
    setActiveKey(selected?.code ?? NONE_KEY);
  }

  function selectValue(next: string | null) {
    onChange(next);
    closeList();
  }

  function moveActive(delta: 1 | -1) {
    if (navigableKeys.length === 0) {
      setActiveKey(null);
      return;
    }
    const currentIndex = activeKey ? navigableKeys.indexOf(activeKey) : -1;
    let nextIndex: number;
    if (currentIndex === -1) {
      nextIndex = delta === 1 ? 0 : navigableKeys.length - 1;
    } else {
      nextIndex = (currentIndex + delta + navigableKeys.length) % navigableKeys.length;
    }
    setActiveKey(navigableKeys[nextIndex]);
  }

  function selectActive() {
    if (activeIsNone) {
      selectValue(null);
      return;
    }
    const option = activeRegion ?? filtered[0];
    if (option) {
      selectValue(option.code);
    } else if (showNoneOption) {
      selectValue(null);
    }
  }

  // Close when pointer interaction happens outside the combobox.
  useEffect(() => {
    if (!isExpanded) return;
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
        setActiveKey(null);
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
    if (nextQuery.trim() === "") {
      setActiveKey(selected?.code ?? NONE_KEY);
      return;
    }
    const matches = filterRegions(regions, nextQuery);
    setActiveKey(matches[0]?.code ?? null);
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
        if (event.key.trim() === "") return;
        event.preventDefault();
        setOpen(true);
        setQuery(event.key);
        const matches = filterRegions(regions, event.key);
        setActiveKey(matches[0]?.code ?? null);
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
        setActiveKey(navigableKeys[0] ?? null);
        break;
      case "End":
        event.preventDefault();
        setActiveKey(navigableKeys[navigableKeys.length - 1] ?? null);
        break;
      case "Enter":
        event.preventDefault();
        selectActive();
        break;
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

  function clearSelection() {
    onChange(null);
    closeList();
  }

  const inputValue = isExpanded ? query : (selected?.name ?? "");
  // While browsing, preview the flag of the keyboard-active country.
  const previewCode = isExpanded
    ? (activeRegion?.code ?? (activeIsNone || !query ? (selected?.code ?? null) : null))
    : (selected?.code ?? null);

  return (
    <Field id={id} label={label} error={error} hint={hint} optional={optional}>
      {(control) => (
        <div ref={rootRef} className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 flex h-[15px] w-5 -translate-y-1/2 items-center justify-center overflow-hidden rounded-[3px] border border-line bg-subtle"
          >
            {previewCode ? (
              <Flag code={previewCode} />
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
            spellCheck={false}
            placeholder={isExpanded ? "Search by country or region" : "Select a country or region"}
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
            className={cn(
              inputClassName,
              "pl-10",
              hasClearButton ? "pr-16" : "pr-10",
              error && errorInputClassName,
            )}
          />

          {hasClearButton ? (
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear country or region"
              title="Clear country or region"
              className="focus-ring absolute inset-y-0 right-7 flex w-8 items-center justify-center rounded-input text-ink-secondary transition-colors duration-150 hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}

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
                aria-label="Countries and regions"
                onMouseDown={(event) => event.preventDefault()}
                className="max-h-56 overflow-y-auto p-1"
              >
                {showNoneOption ? (
                  <li
                    id={noneOptionId}
                    role="option"
                    aria-selected={value === null}
                    onClick={() => selectValue(null)}
                    onMouseEnter={() => setActiveKey(NONE_KEY)}
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 sm:min-h-8",
                      value === null && "bg-brand-soft",
                      activeIsNone && value !== null && "bg-subtle-strong",
                      activeIsNone && value === null && "ring-1 ring-inset ring-brand/40",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-4 w-6 shrink-0 items-center justify-center text-ink-secondary"
                    >
                      <Globe className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                      Not specified
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full",
                        value === null ? "bg-brand text-on-brand" : "text-transparent",
                      )}
                    >
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  </li>
                ) : null}

                {filtered.length > 0 ? (
                  filtered.map((region) => {
                    const isSelected = region.code === value;
                    const isActive = region.code === activeRegion?.code;
                    return (
                      <li
                        key={region.code}
                        id={optionId(region.code)}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => selectValue(region.code)}
                        onMouseEnter={() => setActiveKey(region.code)}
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
                          <Flag code={region.code} />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm text-ink">
                          <span className="font-medium">{region.name}</span>{" "}
                          <span className="text-[11px] text-ink-secondary">{region.code}</span>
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
                      No countries or regions match &ldquo;{query.trim()}&rdquo;. Try a
                      different name or code.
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
