import React, { useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:5000" : `${window.location.protocol}//${window.location.hostname}:5000`);

export default function MonthlyReportsPage() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadSummary() {
      setLoading(true);
      setError("");
      try {
        let response;
        try {
          response = await fetch(`${API_BASE}/api/admin/revenue-summary`);
        } catch (networkError) {
          response = await fetch(`/api/admin/revenue-summary`);
        }
        const json = await response.json();
        if (!mounted) return;
        setSummary(json?.revenue || null);
      } catch (err) {
        if (!mounted) return;
        setError(err?.message || "Failed to load monthly summary");
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadSummary();
    return () => {
      mounted = false;
    };
  }, []);

  const totals = useMemo(() => ({
    stationery: Number(summary?.stationery || 0),
    canteen: Number(summary?.canteen || 0),
    library: Number(summary?.library || 0),
    grandTotal: Number(summary?.grandTotal || 0),
  }), [summary]);

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-4xl rounded-2xl bg-white shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-emerald-700 px-6 py-5 text-white">
          <h1 className="text-2xl font-bold">Monthly Reports</h1>
          <p className="text-emerald-100 mt-1">Monthly EduCoin totals and summary figures.</p>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">Loading report…</div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">{error}</div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <div className="text-sm text-slate-500">Stationery</div>
                <div className="text-2xl font-semibold">{totals.stationery}</div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <div className="text-sm text-slate-500">Canteen</div>
                <div className="text-2xl font-semibold">{totals.canteen}</div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                <div className="text-sm text-slate-500">Library</div>
                <div className="text-2xl font-semibold">{totals.library}</div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 bg-emerald-50">
                <div className="text-sm text-emerald-700">Grand Total</div>
                <div className="text-2xl font-semibold text-emerald-800">{totals.grandTotal || totals.stationery + totals.canteen + totals.library}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}