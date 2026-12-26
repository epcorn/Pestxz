import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const SERIES = [
  { key: "totalComplaints", label: "Total complaints", color: "#2563eb" },
  { key: "closedComplaints", label: "Closed complaints", color: "#16a34a" },
  { key: "totalRegularDone", label: "Regular done", color: "#f59e0b" },
  { key: "totalProductDone", label: "Products done", color: "#8b5cf6" },
];

function shortMonth(month) {
  if (!month) return "";
  const [name, year] = month.split(" ");
  return `${name?.slice(0, 3) || ""}-${year?.slice(-2) || ""}`;
}

function MultiLineChart({ values = [] }) {
  const data = Array.isArray(values) ? values : [];
  const width = 760;
  const height = 260;
  const padding = { top: 18, right: 18, bottom: 38, left: 38 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(
    1,
    ...data.flatMap((item) => SERIES.map((series) => Number(item[series.key]) || 0)),
  );

  const x = (index) =>
    data.length <= 1
      ? padding.left + chartWidth / 2
      : padding.left + (index / (data.length - 1)) * chartWidth;
  const y = (value) => padding.top + chartHeight - (value / maxValue) * chartHeight;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Monthly Trends Overview</CardTitle>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No trend data</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-auto min-w-[620px] w-full"
                role="img"
                aria-label="Monthly trends chart"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const gridY = padding.top + chartHeight * ratio;
                  const gridValue = Math.round(maxValue * (1 - ratio));
                  return (
                    <g key={ratio}>
                      <line
                        x1={padding.left}
                        x2={width - padding.right}
                        y1={gridY}
                        y2={gridY}
                        stroke="#e5e7eb"
                        strokeWidth="1"
                      />
                      <text x={padding.left - 8} y={gridY + 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
                        {gridValue}
                      </text>
                    </g>
                  );
                })}

                {SERIES.map((series) => {
                  const points = data
                    .map((item, index) => `${x(index)},${y(Number(item[series.key]) || 0)}`)
                    .join(" ");
                  return (
                    <g key={series.key}>
                      <polyline
                        points={points}
                        fill="none"
                        stroke={series.color}
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {data.map((item, index) => (
                        <circle
                          key={`${series.key}-${index}`}
                          cx={x(index)}
                          cy={y(Number(item[series.key]) || 0)}
                          r="3"
                          fill={series.color}
                        >
                          <title>{`${series.label}: ${item[series.key] ?? 0}`}</title>
                        </circle>
                      ))}
                    </g>
                  );
                })}

                {data.map((item, index) => (
                  <text
                    key={`${item.month}-${index}`}
                    x={x(index)}
                    y={height - 12}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[10px]"
                  >
                    {shortMonth(item.month)}
                  </text>
                ))}
              </svg>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              {SERIES.map((series) => (
                <span key={series.key} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: series.color }} />
                  {series.label}
                </span>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default MultiLineChart;
