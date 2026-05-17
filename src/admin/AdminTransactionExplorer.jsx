import React, { useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:5000" : `${window.location.protocol}//${window.location.hostname}:5000`);

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function normalizeTransactions(list) {
  return (Array.isArray(list) ? list : []).map((tx, index) => ({
    id: tx?._id || tx?.id || tx?.txHash || `${index}`,
    studentRoll: tx?.studentRoll || tx?.studentId || tx?.roll || tx?.student || "-",
    createdBy: tx?.createdBy || tx?.source || tx?.category || "unknown",
    amount: Number(tx?.amount || tx?.coinsAdded || tx?.totalAmount || 0),
    status: tx?.status || tx?.result || "completed",
    description: tx?.description || tx?.note || tx?.title || "Transaction",
    timestamp: tx?.timestamp || tx?.createdAt || tx?.date || null,
    items: Array.isArray(tx?.items) ? tx.items : [],
  }));
}

export default function AdminTransactionExplorer({
  title,
  description,
  createdBy,
  allowAllSources = false,
}) {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadTransactions() {
      setLoading(true);
      setError("");
      try {
        let response;
        try {
          response = await fetch(`${API_BASE}/api/admin/transactions?limit=200`);
        } catch (networkError) {
          response = await fetch(`/api/admin/transactions?limit=200`);
        }
        const json = await response.json();
        if (!mounted) return;
        const list = normalizeTransactions(json?.transactions || []);
        const filtered = allowAllSources || !createdBy
          ? list
          : list.filter((tx) => String(tx.createdBy).toLowerCase() === String(createdBy).toLowerCase());
        setTransactions(filtered);
      } catch (err) {
        if (!mounted) return;
        setError(err?.message || "Failed to load transactions");
        setTransactions([]);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadTransactions();
    const timer = setInterval(loadTransactions, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [createdBy, allowAllSources]);

  const summary = useMemo(() => {
    const totalCount = transactions.length;
    const totalAmount = transactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    const sourceCounts = transactions.reduce((acc, tx) => {
      const key = String(tx.createdBy || "unknown").toLowerCase();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    return { totalCount, totalAmount, sourceCounts };
  }, [transactions]);

  return (
    <div className="min-h-screen w-full bg-slate-100 py-8 px-4">
      <div className="mx-auto max-w-6xl rounded-2xl bg-white shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-5">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-slate-300 mt-1">{description}</p>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            <div className="text-sm text-slate-500">Transactions</div>
            <div className="text-2xl font-semibold text-slate-900">{summary.totalCount}</div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            <div className="text-sm text-slate-500">Total Amount</div>
            <div className="text-2xl font-semibold text-slate-900">{summary.totalAmount}</div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            <div className="text-sm text-slate-500">Primary Source</div>
            <div className="text-2xl font-semibold text-slate-900">{createdBy || "All sources"}</div>
          </div>
        </div>

        <div className="px-6 pb-6">
          {loading ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">Loading transactions…</div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">{error}</div>
          ) : transactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">No transactions found.</div>
          ) : (
            <div className="space-y-3">
              {transactions.map((tx) => (
                <div key={tx.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-500">{tx.studentRoll}</div>
                      <div className="text-lg font-semibold text-slate-900">{tx.description}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-emerald-700">{tx.amount}</div>
                      <div className="text-xs text-slate-500">{String(tx.status)}</div>
                    </div>
                  </div>

                  {tx.items.length > 0 ? (
                    <ul className="mt-3 grid gap-1 text-sm text-slate-600">
                      {tx.items.map((item, index) => (
                        <li key={`${tx.id}-${index}`}>• {item.itemName || item.name || "Item"} x {item.quantity || 1} @ {item.price || 0}</li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                    <span>Source: {tx.createdBy}</span>
                    <span>Time: {formatDate(tx.timestamp)}</span>
                    <span>ID: {tx.id}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}