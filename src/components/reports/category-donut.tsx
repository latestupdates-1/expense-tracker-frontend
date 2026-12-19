"use client";

import { useRef } from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import type { CategoryDonutSlice } from "@/lib/reports";
import { cn } from "@/lib/utils";

/**
 * Donut geometry in a 100×100 viewBox. The stroke keeps a constant 30px
 * thickness at both rendered sizes (180px mobile, 220px from `md` up) thanks
 * to `vector-effect: non-scaling-stroke`, so the hole is ~114px / ~146px wide.
 */
const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const STROKE_WIDTH = 30;
/** Gap between slices in viewBox units (~2px at the rendered sizes). */
const SLICE_GAP = 1;
const GEOMETRY_SCALE = 1_000_000n;

/**
 * Ratio of two non-negative minor-unit amounts as a pixel-precision number
 * (display geometry only; all money arithmetic stays in BigInt).
 */
function geometryRatio(numerator: bigint, denominator: bigint): number {
  if (numerator <= 0n || denominator <= 0n) return 0;
  return (
    Number((numerator * GEOMETRY_SCALE) / denominator) /
    Number(GEOMETRY_SCALE)
  );
}

interface DonutArc {
  slice: CategoryDonutSlice;
  start: number;
  length: number;
}

/**
 * Splits the ring into one dash per slice using cumulative integer ratios so
 * the arcs always add up to the full circumference with an equal gap between
 * neighbours.
 */
function buildArcs(slices: ReadonlyArray<CategoryDonutSlice>): DonutArc[] {
  const totalMinor = slices.reduce((sum, slice) => sum + slice.amountMinor, 0n);
  if (totalMinor <= 0n) return [];
  const usable = CIRCUMFERENCE - SLICE_GAP * slices.length;
  let cumulativeMinor = 0n;

  return slices.map((slice, index) => {
    const startFraction = geometryRatio(cumulativeMinor, totalMinor);
    cumulativeMinor += slice.amountMinor;
    const endFraction = geometryRatio(cumulativeMinor, totalMinor);
    const start = index * SLICE_GAP + startFraction * usable;
    const end = index * SLICE_GAP + endFraction * usable;
    return { slice, start, length: Math.max(0, end - start) };
  });
}

interface CategoryDonutProps {
  slices: CategoryDonutSlice[];
  /** Formatted period total shown in the center label. */
  totalLabel: string;
  /** Segment highlighted by a hovered/focused row or hovered slice. */
  activeIndex: number | null;
  onSegmentEnter: (index: number) => void;
  onSegmentLeave: (index: number) => void;
  /** Mouse click or second touch tap on a slice. */
  onSliceClick: (slice: CategoryDonutSlice) => void;
}

/**
 * Expense-share donut for the Spending by Category card.
 *
 * The whole chart is decorative (`aria-hidden`); the ranked list next to it
 * carries the same names, amounts and integer-computed shares for assistive
 * technology and keyboard users. Slices share colors with the list dots and
 * bars, fade to 40% while another segment is highlighted, and expose a
 * white tooltip on hover/focus/tap. Clicking a slice follows the same
 * Transactions link as its row (or expands the list for "Remaining
 * categories"); touch first reveals the tooltip, the next tap activates.
 */
export function CategoryDonut({
  slices,
  totalLabel,
  activeIndex,
  onSegmentEnter,
  onSegmentLeave,
  onSliceClick,
}: CategoryDonutProps) {
  const currency = useCurrency();
  const arcs = buildArcs(slices);
  const activeSlice =
    activeIndex !== null ? (slices[activeIndex] ?? null) : null;

  /** Last pointer type seen on a slice, to distinguish touch from mouse. */
  const lastPointerTypeRef = useRef<string>("mouse");
  /** Whether the tooltip was already open for the slice when pressed. */
  const wasActiveOnPointerDownRef = useRef(false);

  // Shrink the total to fit the hole: a conservative average character width
  // of 0.58em is assumed, and the label is sized against 62% of the donut's
  // width (≈112px / ≈136px), which sits inside the 114px / 146px hole.
  // `FRw 1,234,567,890` renders at ~11px on the 180px donut instead of
  // overflowing, while short/typical amounts reach the 20–24px cap.
  const totalFontSize = `min(24px, calc(62cqw / ${Math.max(
    1,
    totalLabel.length * 0.58,
  ).toFixed(2)}))`;

  const activeAmountLabel = activeSlice
    ? currency.formatMinorUnits(activeSlice.amountMinor)
    : "";

  return (
    <div
      aria-hidden="true"
      data-category-donut=""
      style={{ containerType: "inline-size" }}
      className="relative mx-auto size-[180px] shrink-0 md:mx-0 md:size-[220px]"
    >
      <svg viewBox="0 0 100 100" focusable="false" className="block size-full">
        <g transform="rotate(-90 50 50)">
          {arcs.map(({ slice, start, length }, index) => {
            const isInteractive =
              slice.isRemaining || slice.categoryId !== null;
            return (
              <circle
                key={slice.key}
                cx={50}
                cy={50}
                r={RADIUS}
                fill="none"
                stroke={slice.color}
                strokeWidth={STROKE_WIDTH}
                vectorEffect="non-scaling-stroke"
                strokeDasharray={`${length.toFixed(4)} ${(
                  CIRCUMFERENCE - length
                ).toFixed(4)}`}
                strokeDashoffset={(-start).toFixed(4)}
                pointerEvents="stroke"
                className={cn(
                  "transition-opacity duration-150 motion-reduce:transition-none",
                  isInteractive ? "cursor-pointer" : "cursor-default",
                )}
                opacity={
                  activeIndex !== null && activeIndex !== index ? 0.4 : 1
                }
                onPointerDown={(event) => {
                  lastPointerTypeRef.current = event.pointerType;
                  wasActiveOnPointerDownRef.current = activeIndex === index;
                  onSegmentEnter(index);
                }}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") onSegmentEnter(index);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") onSegmentLeave(index);
                }}
                onClick={() => {
                  const isTouchLike =
                    lastPointerTypeRef.current !== "mouse" &&
                    !wasActiveOnPointerDownRef.current;
                  if (isTouchLike) {
                    // First tap only reveals the tooltip; the next tap on the
                    // same slice activates it.
                    return;
                  }
                  onSliceClick(slice);
                }}
              />
            );
          })}
        </g>
      </svg>

      {/* Center label */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        <span className="text-xs leading-4 text-ink-secondary">
          Total expenses
        </span>
        <span
          className="mt-0.5 max-w-full whitespace-nowrap font-semibold leading-tight tracking-tight tabular-nums text-ink"
          style={{ fontSize: totalFontSize }}
        >
          {totalLabel}
        </span>
      </div>

      {/* Tooltip: visual card; the list carries the same figures accessibly */}
      <div
        data-donut-tooltip=""
        className={cn(
          "pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-52 max-w-[calc(100vw-2rem)] -translate-x-1/2 transition-opacity duration-150 motion-reduce:transition-none",
          activeSlice ? "visible opacity-100" : "invisible opacity-0",
        )}
      >
        {activeSlice ? (
          <div className="rounded-xl border border-line bg-surface p-3 text-left shadow-popover">
            <p className="flex items-start gap-1.5 text-xs font-semibold text-ink">
              <span
                aria-hidden="true"
                className="mt-0.5 size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: activeSlice.color }}
              />
              <span className="min-w-0 break-words">
                {activeSlice.label}
              </span>
            </p>
            <dl className="mt-1.5 space-y-1 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-ink-secondary">Amount</dt>
                <dd className="min-w-0 break-words text-right font-medium tabular-nums text-ink">
                  {activeAmountLabel}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-ink-secondary">Share</dt>
                <dd className="min-w-0 break-words text-right font-medium tabular-nums text-ink">
                  {activeSlice.share.label}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
      </div>
    </div>
  );
}
