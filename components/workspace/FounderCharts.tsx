"use client";

import { useState } from "react";
import Link from "next/link";
import type { HealthPillar, TimeBucket } from "@/lib/analytics/founder-engine";

export type TrendSeriesDef = {
  key: keyof Pick<
    TimeBucket,
    | "uniqueVisitors"
    | "uniqueBloggers"
    | "pageviews"
    | "bloggerViews"
    | "conversions"
    | "orders"
    | "enquiries"
    | "receiptsAmount"
    | "expensesAmount"
  >;
  label: string;
  color: string;
  isCurrency?: boolean;
};

export function MultiSeriesTrendChart({
  data,
  series,
  activeKeys,
  onToggleKey,
  currency = "USD",
  showMovingAvg = false,
  height = 260,
}: {
  data: TimeBucket[];
  series: TrendSeriesDef[];
  activeKeys: TrendSeriesDef["key"][];
  onToggleKey: (key: TrendSeriesDef["key"]) => void;
  currency?: string;
  showMovingAvg?: boolean;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleSeries = series.filter((s) => activeKeys.includes(s.key));
  const width = 760;
  const padL = 52;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  let maxVal = 0;
  for (const pt of data) {
    for (const s of visibleSeries) {
      const v = Number(pt[s.key] || 0);
      if (v > maxVal) maxVal = v;
    }
  }
  const hasAnyValue = maxVal > 0;
  const yMax = hasAnyValue ? Math.ceil(maxVal * 1.18 * 10) / 10 : 4;
  const xStep = data.length > 1 ? plotW / (data.length - 1) : 0;

  const xOf = (i: number) => (data.length === 1 ? padL + plotW / 2 : padL + i * xStep);
  const yOf = (v: number) => padT + plotH - (Math.max(0, v) / Math.max(0.0001, yMax)) * plotH;

  const makePath = (vals: number[]) => {
    if (vals.length === 0) return "";
    if (vals.length === 1) return `M ${xOf(0)} ${yOf(vals[0])}`;
    let d = `M ${xOf(0).toFixed(1)} ${yOf(vals[0]).toFixed(1)}`;
    for (let i = 1; i < vals.length; i++) {
      const x0 = xOf(i - 1);
      const y0 = yOf(vals[i - 1]);
      const x1 = xOf(i);
      const y1 = yOf(vals[i]);
      const cx = (x0 + x1) / 2;
      d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const makeArea = (vals: number[]) => {
    if (vals.length === 0) return "";
    const line = makePath(vals);
    const baseY = (padT + plotH).toFixed(1);
    return `${line} L ${xOf(vals.length - 1).toFixed(1)} ${baseY} L ${xOf(0).toFixed(1)} ${baseY} Z`;
  };

  const formatY = (val: number) => {
    if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
    return String(Math.round(val));
  };

  const labelStep = Math.max(1, Math.ceil(data.length / 8));
  const hovered = hoverIdx !== null && data[hoverIdx] ? data[hoverIdx] : null;
  const primarySeries = visibleSeries[0];
  const movingAvgVals =
    showMovingAvg && primarySeries && data.length >= 3
      ? data.map((_, i) => {
          const start = Math.max(0, i - 2);
          const slice = data.slice(start, i + 1).map((p) => Number(p[primarySeries.key] || 0));
          return slice.reduce((a, b) => a + b, 0) / slice.length;
        })
      : [];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {series.map((s) => {
          const active = activeKeys.includes(s.key);
          const total = data.reduce((acc, p) => acc + Number(p[s.key] || 0), 0);
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => onToggleKey(s.key)}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
              style={{
                borderColor: active ? `${s.color}88` : "rgba(255,255,255,0.1)",
                background: active ? `${s.color}1c` : "rgba(255,255,255,0.02)",
                color: active ? "#f3f6fb" : "#8b98ab",
              }}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: s.color, opacity: active ? 1 : 0.35 }}
              />
              <span>{s.label}</span>
              <span className="tabular-nums opacity-75">
                {s.isCurrency ? `${currency} ${total.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : total}
              </span>
            </button>
          );
        })}
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[440px] select-none"
          role="img"
          aria-label="Live interactive trend chart"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            {visibleSeries.map((s) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
              </linearGradient>
            ))}
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + plotH * (1 - frac);
            const val = yMax * frac;
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray={frac === 0 ? undefined : "3 4"}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#7f8ea3"
                  fontSize="10"
                  className="tabular-nums"
                >
                  {formatY(val)}
                </text>
              </g>
            );
          })}

          {visibleSeries.map((s, idx) => {
            const vals = data.map((p) => Number(p[s.key] || 0));
            return (
              <g key={s.key}>
                {idx < 2 && <path d={makeArea(vals)} fill={`url(#grad-${s.key})`} />}
                <path
                  d={makePath(vals)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={idx === 0 ? 2.4 : 1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {data.length <= 16 &&
                  vals.map((v, i) => (
                    <circle
                      key={i}
                      cx={xOf(i)}
                      cy={yOf(v)}
                      r={hoverIdx === i ? 4.5 : 2.6}
                      fill={s.color}
                      stroke="#0c1119"
                      strokeWidth="1.2"
                    />
                  ))}
              </g>
            );
          })}

          {movingAvgVals.length > 0 && primarySeries && (
            <path
              d={makePath(movingAvgVals)}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeDasharray="5 4"
            />
          )}

          {data.map((pt, i) =>
            i % labelStep === 0 || i === data.length - 1 ? (
              <text
                key={pt.key}
                x={xOf(i)}
                y={height - 10}
                textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
                fill="#7f8ea3"
                fontSize="10"
              >
                {pt.shortLabel || pt.label}
              </text>
            ) : null,
          )}

          {hoverIdx !== null && data[hoverIdx] && (
            <line
              x1={xOf(hoverIdx)}
              y1={padT}
              x2={xOf(hoverIdx)}
              y2={padT + plotH}
              stroke="rgba(255,255,255,0.28)"
              strokeDasharray="3 3"
            />
          )}

          {data.map((pt, i) => {
            const sliceW = data.length > 1 ? plotW / data.length : plotW;
            const x = data.length > 1 ? xOf(i) - sliceW / 2 : padL;
            return (
              <rect
                key={`hit-${pt.key}`}
                x={Math.max(padL, x)}
                y={padT}
                width={Math.max(6, sliceW)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => setHoverIdx(i)}
                className="cursor-crosshair"
              />
            );
          })}

          {!hasAnyValue && (
            <text
              x={padL + plotW / 2}
              y={padT + plotH / 2 - 4}
              textAnchor="middle"
              fill="#7f8ea3"
              fontSize="12"
            >
              Awaiting recorded activity in the selected time range (live stream active)
            </text>
          )}
        </svg>

        {hovered && hoverIdx !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-[180px] rounded-xl border px-3 py-2 text-[11px] shadow-2xl"
            style={{
              left: hoverIdx > data.length * 0.62 ? "12px" : "auto",
              right: hoverIdx > data.length * 0.62 ? "auto" : "12px",
              background: "rgba(12, 17, 25, 0.94)",
              borderColor: "rgba(255,255,255,0.14)",
              backdropFilter: "blur(8px)",
            }}
          >
            <div className="mb-1 font-semibold text-white">{hovered.label}</div>
            <div className="space-y-0.5">
              {visibleSeries.map((s) => {
                const v = Number(hovered[s.key] || 0);
                return (
                  <div key={s.key} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-slate-300">
                      <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                      {s.label}
                    </span>
                    <span className="font-semibold tabular-nums text-white">
                      {s.isCurrency
                        ? `${currency} ${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : v.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export type DonutSlice = {
  key: string;
  label: string;
  value: number;
  color: string;
};

export function DonutChartSvg({
  slices,
  centerLabel,
  centerValue,
  emptyLabel = "No data yet",
  size = 172,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  emptyLabel?: string;
  size?: number;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const nonZero = slices.filter((s) => s.value > 0);
  const total = nonZero.reduce((a, b) => a + b.value, 0);
  const r = 64;
  const circ = 2 * Math.PI * r;
  const activeSlice = nonZero.find((s) => s.key === hovered) || null;

  const arcSegments = (() => {
    let running = 0;
    return nonZero.map((s) => {
      const frac = total > 0 ? s.value / total : 0;
      const dash = frac * circ;
      const gap = circ - dash;
      const curOffset = running;
      running += dash;
      return { ...s, dash, gap, curOffset };
    });
  })();

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle cx="80" cy="80" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="18" />
          {total > 0 &&
            arcSegments.map((seg) => {
              const isActive = hovered === seg.key;
              return (
                <circle
                  key={seg.key}
                  cx="80"
                  cy="80"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isActive ? 22 : 18}
                  strokeDasharray={`${Math.max(1.5, seg.dash - 1)} ${seg.gap + 1}`}
                  strokeDashoffset={-seg.curOffset}
                  className="cursor-pointer transition-all duration-150"
                  style={{ opacity: hovered && !isActive ? 0.45 : 1 }}
                  onMouseEnter={() => setHovered(seg.key)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <div className="text-lg font-semibold leading-tight tabular-nums text-white">
            {activeSlice
              ? `${Math.round((activeSlice.value / Math.max(1, total)) * 100)}%`
              : total > 0
                ? centerValue
                : "0"}
          </div>
          <div className="mt-0.5 max-w-[92px] truncate text-[10px] uppercase tracking-wider text-slate-400">
            {activeSlice ? activeSlice.label : total > 0 ? centerLabel : emptyLabel}
          </div>
        </div>
      </div>

      <div className="w-full min-w-0 flex-1 space-y-1.5">
        {nonZero.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-xs text-slate-400">
            {emptyLabel}
          </div>
        ) : (
          nonZero.slice(0, 7).map((s) => {
            const pct = total > 0 ? (s.value / total) * 100 : 0;
            const isActive = hovered === s.key;
            return (
              <div
                key={s.key}
                onMouseEnter={() => setHovered(s.key)}
                onMouseLeave={() => setHovered(null)}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors"
                style={{ background: isActive ? "rgba(255,255,255,0.06)" : "transparent" }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="truncate text-slate-200">{s.label}</span>
                </div>
                <div className="shrink-0 tabular-nums text-slate-300">
                  <span className="font-semibold text-white">{s.value.toLocaleString()}</span>
                  <span className="ml-1.5 text-[11px] text-slate-400">{pct.toFixed(1)}%</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function HorizontalBarList({
  items,
  emptyLabel = "No recorded items in this range",
  valueFormatter,
}: {
  items: { key: string; label: string; sublabel?: string; value: number; color?: string; href?: string }[];
  emptyLabel?: string;
  valueFormatter?: (v: number) => string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-white/10 px-3 py-5 text-center text-xs text-slate-400">
        {emptyLabel}
      </div>
    );
  }
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((a, b) => a + b.value, 0);

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const w = item.value === 0 ? 0 : Math.max(3, (item.value / maxVal) * 100);
        const pct = total > 0 ? (item.value / total) * 100 : 0;
        const barColor = item.color || "#8dd5c3";
        const content = (
          <div className="group space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="truncate font-medium text-slate-100 group-hover:text-white">{item.label}</span>
                {item.sublabel && <span className="ml-2 text-[11px] text-slate-400">{item.sublabel}</span>}
              </div>
              <div className="shrink-0 tabular-nums">
                <span className="font-semibold text-white">
                  {valueFormatter ? valueFormatter(item.value) : item.value.toLocaleString()}
                </span>
                <span className="ml-1.5 text-[10px] text-slate-400">{pct.toFixed(0)}%</span>
              </div>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, w)}%`,
                  background: `linear-gradient(90deg, ${barColor}99, ${barColor})`,
                }}
              />
            </div>
          </div>
        );

        return item.href ? (
          <Link key={item.key} href={item.href} className="block rounded-md px-1 py-0.5 hover:bg-white/[0.03]">
            {content}
          </Link>
        ) : (
          <div key={item.key}>{content}</div>
        );
      })}
    </div>
  );
}

export function HealthRadarSvg({ pillars }: { pillars: HealthPillar[] }) {
  const [active, setActive] = useState<string | null>(null);
  const cx = 150;
  const cy = 128;
  const maxR = 84;
  const n = pillars.length || 6;

  const pt = (idx: number, frac: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * frac,
      y: cy + Math.sin(angle) * maxR * frac,
    };
  };

  const polyPoints = pillars
    .map((p, i) => {
      const ratio = p.max > 0 ? p.score / p.max : 0;
      const { x, y } = pt(i, Math.max(0.08, Math.min(1, ratio)));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const focused = pillars.find((p) => p.key === active) || null;

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 300 256"
        className="h-auto w-full max-w-[295px]"
        role="img"
        aria-label="Six pillar executive health radar"
      >
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <polygon
            key={ring}
            points={pillars
              .map((_, i) => {
                const p = pt(i, ring);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(" ")}
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeDasharray={ring === 1 ? undefined : "2 3"}
          />
        ))}

        {pillars.map((_, i) => {
          const end = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="rgba(255,255,255,0.08)" />;
        })}

        <polygon
          points={polyPoints}
          fill="rgba(141, 213, 195, 0.22)"
          stroke="#8dd5c3"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {pillars.map((pillar, i) => {
          const ratio = pillar.max > 0 ? pillar.score / pillar.max : 0;
          const dot = pt(i, Math.max(0.08, Math.min(1, ratio)));
          const lbl = pt(i, 1.25);
          const isHot = active === pillar.key;
          const color =
            pillar.status === "strong" ? "#8dd5c3" : pillar.status === "early" ? "#d5bb83" : "#f1a6a6";
          const shortName = pillar.label.split("&")[0].trim();
          return (
            <g
              key={pillar.key}
              className="cursor-pointer"
              onMouseEnter={() => setActive(pillar.key)}
              onMouseLeave={() => setActive(null)}
            >
              <circle cx={dot.x} cy={dot.y} r={isHot ? 6.5 : 4.5} fill={color} stroke="#0c1119" strokeWidth="1.6" />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor={lbl.x < cx - 12 ? "end" : lbl.x > cx + 12 ? "start" : "middle"}
                dominantBaseline="middle"
                fill={isHot ? "#ffffff" : "#9aa8bc"}
                fontSize="9.5"
                fontWeight={isHot ? "700" : "500"}
              >
                {shortName}
              </text>
              <text
                x={lbl.x}
                y={lbl.y + 11}
                textAnchor={lbl.x < cx - 12 ? "end" : lbl.x > cx + 12 ? "start" : "middle"}
                dominantBaseline="middle"
                fill={color}
                fontSize="9"
                fontWeight="700"
                className="tabular-nums"
              >
                {pillar.score}/{pillar.max}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 min-h-[34px] w-full rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-1.5 text-center text-[11px] text-slate-300">
        {focused ? (
          <>
            <span className="font-semibold text-white">{focused.label}:</span> {focused.basis}
          </>
        ) : (
          <span className="text-slate-400">Hover any vertex to inspect the live database evidence behind each score.</span>
        )}
      </div>
    </div>
  );
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ActivityHeatmapSvg({
  matrix,
  accent = "#8dd5c3",
  label = "views",
}: {
  matrix: number[][];
  accent?: string;
  label?: string;
}) {
  const [cell, setCell] = useState<{ d: number; h: number; v: number } | null>(null);
  let max = 0;
  for (const row of matrix) {
    for (const v of row) if (v > max) max = v;
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <div className="min-w-[460px] space-y-1">
          <div className="grid grid-cols-[36px_repeat(24,minmax(0,1fr))] gap-1 text-[9px] text-slate-500">
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="text-center tabular-nums">
                {h % 3 === 0 ? String(h).padStart(2, "0") : ""}
              </span>
            ))}
          </div>
          {matrix.map((row, d) => (
            <div key={d} className="grid grid-cols-[36px_repeat(24,minmax(0,1fr))] items-center gap-1">
              <span className="text-[10px] font-medium text-slate-400">{DAY_NAMES[d]}</span>
              {row.map((v, h) => {
                const intensity = max > 0 ? v / max : 0;
                return (
                  <button
                    key={h}
                    type="button"
                    onMouseEnter={() => setCell({ d, h, v })}
                    onMouseLeave={() => setCell(null)}
                    aria-label={`${DAY_NAMES[d]} ${String(h).padStart(2, "0")}:00 UTC — ${v} ${label}`}
                    className="h-4 rounded-[3px] border border-white/[0.04] transition-transform hover:scale-110"
                    style={{
                      background:
                        v === 0
                          ? "rgba(255,255,255,0.035)"
                          : `${accent}${Math.round(45 + intensity * 200)
                              .toString(16)
                              .padStart(2, "0")}`,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
        <span>
          {cell
            ? `${DAY_NAMES[cell.d]} · ${String(cell.h).padStart(2, "0")}:00–${String(cell.h).padStart(2, "0")}:59 UTC → ${cell.v} ${label}`
            : max === 0
              ? `No ${label} recorded yet in this window (UTC hours).`
              : `Peak cell: ${max} ${label}/hour (UTC). Hover any tile for exact count.`}
        </span>
        <div className="flex items-center gap-1">
          <span>Low</span>
          {[0.1, 0.35, 0.65, 1].map((f) => (
            <span
              key={f}
              className="h-2.5 w-2.5 rounded-[2px]"
              style={{
                background: `${accent}${Math.round(35 + f * 205)
                  .toString(16)
                  .padStart(2, "0")}`,
              }}
            />
          ))}
          <span>High</span>
        </div>
      </div>
    </div>
  );
}

export function FunnelChart({
  steps,
}: {
  steps: { label: string; value: number; href: string; color: string }[];
}) {
  const max = Math.max(1, ...steps.map((s) => s.value));

  return (
    <div className="space-y-2">
      {steps.map((step, i) => {
        const w = step.value === 0 ? 4 : Math.max(10, (step.value / max) * 100);
        const prev = i > 0 ? steps[i - 1].value : null;
        const stepPct = prev && prev > 0 ? Math.min(100, (step.value / prev) * 100) : null;
        return (
          <Link
            key={step.label}
            href={step.href}
            className="group block rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 transition-colors hover:border-white/[0.18] hover:bg-white/[0.04]"
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.07] text-[10px] font-bold text-slate-200">
                  {i + 1}
                </span>
                <span className="font-medium text-slate-100 group-hover:text-white">{step.label}</span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                {stepPct !== null && (
                  <span className="text-[10px] text-slate-400">
                    Step: <strong className="text-slate-200">{stepPct.toFixed(1)}%</strong>
                  </span>
                )}
                <span className="font-semibold text-white">{step.value.toLocaleString()}</span>
              </div>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${w}%`, background: `linear-gradient(90deg, ${step.color}aa, ${step.color})` }}
              />
            </div>
          </Link>
        );
      })}
    </div>
  );
}
