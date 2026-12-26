import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const COLORS = {
  complaint: ["#ef4444", "#f59e0b", "#eab308", "#6b7280", "#8b5cf6"],
  regular: ["#3b82f6", "#64748b", "#f97316"],
  product: ["#06b6d4", "#a855f7", "#ec4899"],
};

const normalizeLabel = (key) => {
  const labels = {
    open: "Open",
    Open: "Open",
    inProgress: "In Progress",
    "In Progress": "In Progress",
    closed: "Closed",
    Close: "Closed",
    closeReq: "Close Req",
    CloseReq: "Close Req",
    reopenCount: "Reopened",
    Reopened: "Reopened",
    "Done Products Services": "Done",
    "Pending Products Services": "Pending",
    "Missed Products Services": "Missed",
    "Done Regular Services": "Done",
    "Pending Regular Services": "Pending",
    "Missed Regular Services": "Missed",
  };
  return labels[key] || key;
};

function PieChart({ values = {}, modelKey = "" }) {
  const ignored = ["allcomplaints", "Invalid", "total", "completed"];
  const items = Object.entries(values)
    .filter(([key, value]) => !ignored.includes(key) && Number(value) > 0)
    .map(([key, value]) => ({ label: normalizeLabel(key), value: Number(value) }));

  const rawType = modelKey.split(" ")[0].toLowerCase();
  const chartType = rawType.startsWith("complaint") ? "complaint" : rawType;
  const palette = COLORS[chartType] || ["#94a3b8", "#64748b", "#475569"];
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <Card className="w-full max-w-sm ring-0">
      <CardHeader>
        <CardTitle>Status of {modelKey}</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No chart data</p>
        ) : (
          <div className="grid items-center gap-3 sm:grid-cols-[140px_1fr]">
            <svg
              viewBox="0 0 120 120"
              className="mx-auto h-36 w-36"
              role="img"
              aria-label={`${modelKey} chart`}
            >
              <circle cx="60" cy="60" r={radius} fill="none" stroke="#e5e7eb" strokeWidth="16" />
              {items.map((item, index) => {
                const length = (item.value / total) * circumference;
                const dashOffset = -offset;
                offset += length;
                return (
                  <circle
                    key={`${item.label}-${index}`}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={palette[index % palette.length]}
                    strokeWidth="16"
                    strokeDasharray={`${Math.max(length - 2, 0)} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90 60 60)"
                  >
                    <title>{`${item.label}: ${item.value}`}</title>
                  </circle>
                );
              })}
              <text x="60" y="57" textAnchor="middle" className="fill-foreground text-xl font-bold">
                {total}
              </text>
              <text x="60" y="72" textAnchor="middle" className="fill-muted-foreground text-[8px]">
                total
              </text>
            </svg>
            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: palette[index % palette.length] }}
                    />
                    {item.label}
                  </span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default PieChart;
