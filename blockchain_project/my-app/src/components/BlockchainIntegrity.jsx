import React, { useEffect, useState } from 'react';

export default function BlockchainIntegrity() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [recent, setRecent] = useState([]);

  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

  async function checkIntegrity() {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/blockchain/validate`);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const j = await res.json();
      setStatus(j);
    } catch (e) {
      setError(e.message || String(e));
    } finally { setLoading(false); }
  }

  async function fetchRecent() {
    try {
      const res = await fetch(`${API_BASE}/api/blockchain/transactions?limit=8`);
      if (!res.ok) return;
      const j = await res.json();
      const list = Array.isArray(j) ? j : (j.transactions || j.data || []);
      setRecent(list || []);
    } catch (e) {
      // ignore
    }
  }

  useEffect(() => {
    checkIntegrity();
    fetchRecent();
  }, []);

  return (
    <div style={{ padding: 12, borderRadius: 8, background: '#fff', boxShadow: '0 6px 18px rgba(2,6,23,0.06)', maxWidth: 420 }}>
      <h3 style={{ margin: 0, marginBottom: 8 }}>🔗 Blockchain Integrity</h3>
      <div style={{ fontSize: 13, color: '#374151', marginBottom: 8 }}>Quick health check and recent on-chain transactions.</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button onClick={checkIntegrity} disabled={loading} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid rgba(0,0,0,0.06)', background: '#f9fafb', cursor: 'pointer' }}>
          {loading ? 'Checking…' : 'Check Integrity'}
        </button>
        <button onClick={fetchRecent} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid rgba(0,0,0,0.06)', background: '#fff', cursor: 'pointer' }}>Refresh Recent</button>
      </div>

      {error ? <div style={{ color: '#dc2626', marginBottom: 8 }}>{error}</div> : null}

      {status ? (
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 700, color: status.valid ? '#065f46' : '#b91c1c' }}>{status.message || (status.valid ? 'Chain valid' : 'Chain invalid')}</div>
          {status.details ? <pre style={{ fontSize: 12, marginTop: 6 }}>{JSON.stringify(status.details, null, 2)}</pre> : null}
        </div>
      ) : null}

      <div style={{ marginTop: 6 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Recent on-chain</div>
        {recent.length === 0 ? <div style={{ color: '#6b7280' }}>No recent on-chain transactions found.</div> : (
          <div style={{ display: 'grid', gap: 8 }}>
            {recent.map((r, i) => (
              <div key={r.txHash || r._id || i} style={{ padding: 8, borderRadius: 8, background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>{(r.txHash || r._id || '').toString().slice(0,10)}…</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>{r.studentId || r.roll || ''} — {r.description || r.title || ''}</div>
                </div>
                <div style={{ textAlign: 'right', fontWeight: 700, color: '#ea580c' }}>+{Math.abs(Number(r.amount || 0))} ED</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
