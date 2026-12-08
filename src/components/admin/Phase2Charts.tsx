import React from 'react';

export interface ChartDatum {
  label: string;
  value: number;
  secondaryValue?: number;
}

export function HorizontalBarChart({
  title,
  subtitle,
  data,
  emptyLabel = 'No records available yet.',
  barColor = '#162C4E',
}: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  emptyLabel?: string;
  barColor?: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div>
        <h3 className="font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {data.length === 0 ? (
        <p className="text-sm text-slate-500 py-4">{emptyLabel}</p>
      ) : (
        <div className="space-y-3">
          {data.map((item) => {
            const pct = Math.round((item.value / maxVal) * 100);
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 truncate">{item.label}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {item.value}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MonthlyTrendChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle?: string;
  data: Array<{ label: string; enquiries: number; applications: number }>;
}) {
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.enquiries, d.applications]));

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#162C4E]" />
            <span>Enquiries</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#9A6B2F]" />
            <span>Applications</span>
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          Monthly trends populate automatically as enquiries and applications arrive.
        </p>
      ) : (
        <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4 border-b border-slate-200 pb-2">
          {data.map((m) => {
            const enqH = Math.max(4, Math.round((m.enquiries / maxVal) * 120));
            const appH = Math.max(4, Math.round((m.applications / maxVal) * 120));
            return (
              <div key={m.label} className="flex flex-col items-center gap-1.5">
                <div className="flex items-end gap-1.5 h-32">
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                      {m.enquiries}
                    </span>
                    <div
                      className="w-3.5 sm:w-4 bg-[#162C4E] rounded-t"
                      style={{ height: `${enqH}px` }}
                      title={`Enquiries: ${m.enquiries}`}
                    />
                  </div>
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                      {m.applications}
                    </span>
                    <div
                      className="w-3.5 sm:w-4 bg-[#9A6B2F] rounded-t"
                      style={{ height: `${appH}px` }}
                      title={`Applications: ${m.applications}`}
                    />
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-600">{m.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
