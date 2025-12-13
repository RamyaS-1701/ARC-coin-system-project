import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './LibraryDashboard.css';

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

export default function LibraryDashboard() {
  const navigate = useNavigate();
  const [creditedAmount, setCreditedAmount] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledger, setLedger] = useState([]);

  useEffect(() => {
    let mounted = true;
    async function fetchCredited(){
      try{
        const res = await fetch(`${API_BASE}/api/library/credit`);
        if(!res.ok) throw new Error('Network response not ok');
        const j = await res.json();
        const amt = (j && (typeof j.amount_credited === 'number' ? j.amount_credited : Number(j.amount_credited || 0))) || 0;
        if(mounted) setCreditedAmount(amt);
      }catch(e){ console.warn('Could not fetch credited amount', e); if(mounted) setCreditedAmount(0); }
    }
    fetchCredited();
    const iv = setInterval(fetchCredited, 10000); // poll every 10s
    return () => { mounted = false; clearInterval(iv); };
  }, []);

  // Fetch library transaction history (all penalties paid and credited)
  useEffect(() => {
    let mounted = true;
    const fetchLedger = async () => {
      setLedgerLoading(true);
      try {
        // Try to fetch from the new library history endpoint
        let r;
        try { r = await fetch(`${API_BASE}/api/library/history?limit=120`); }
        catch (e) { r = await fetch(`/api/library/history?limit=120`); }
        const j = await r.json();
        if (!mounted) return;
        console.log('Fetched library history:', j);
        setLedger(j && j.success ? (j.entries || []) : []);
      } catch (err) {
        console.error('Failed to load library history', err);
        if (mounted) setLedger([]);
      } finally {
        if (mounted) setLedgerLoading(false);
      }
    };
    fetchLedger();
    const tid = setInterval(fetchLedger, 15000);
    return () => { mounted = false; clearInterval(tid); };
  }, []);

  const buttons = [
    { key: 'add-books', emoji: '📚', label: 'Add Books', to: '/library/add-books', cls: 'btn-blue' },
    { key: 'issue-book', emoji: '📖', label: 'Issue Book', to: '/library/issue-book', cls: 'btn-green' },
    { key: 'due-list', emoji: '⏰', label: 'Due List', to: '/library/due-list', cls: 'btn-yellow' },
    { key: 'returned-list', emoji: '✅', label: 'Returned List', to: '/library/returned-list', cls: 'btn-purple' },
    { key: 'penalty', emoji: '💰', label: 'Penalty', to: '/library/penalty', cls: 'btn-pink' },
  ];

  const Button = ({ item }) => (
    <button
      onClick={() => navigate(item.to)}
      className={`lib-btn ${item.cls}`}
      aria-label={item.label}
    >
      <div className="lib-btn-left">
        <span className="lib-emoji" aria-hidden>{item.emoji}</span>
        <span className="lib-label">{item.label}</span>
      </div>
      <div className="lib-arrow">›</div>
    </button>
  );

  return (
    <div className="lib-page">
      <div className="lib-card">
        {/* Credited amount box (top-right) */}
        <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 30 }}>
          <div style={{ background: '#eef2ff', color: '#1e3a8a', fontWeight: 700, padding: '8px 16px', borderRadius: 10 }} aria-live="polite">
            Total Educoins Credited: {creditedAmount !== null ? creditedAmount : '—'}
          </div>
        </div>
        <div className="lib-card-top" />
        <div className="lib-card-body">
          <h1 className="lib-title">Welcome to the Library Dashboard</h1>
          <p className="lib-sub">Hello, Librarian!</p>

          <div className="lib-grid">
            {buttons.slice(0, 2).map((b) => (
              <div key={b.key} className="lib-grid-item">
                <Button item={b} />
              </div>
            ))}

            {buttons.slice(2, 4).map((b) => (
              <div key={b.key} className="lib-grid-item">
                <Button item={b} />
              </div>
            ))}

            <div className="lib-grid-item lib-grid-span-2">
              <Button item={buttons[4]} />
            </div>
          </div>
        </div>
      </div>
      {/* Right-corner Library History panel */}
      <div className="lib-ledger">
        <h2 className="lib-ledger-title">📚 Library History (Penalties Received)</h2>
        {ledgerLoading ? (
          <div className="lib-muted">Loading library history…</div>
        ) : ledger && ledger.length > 0 ? (
          <div className="lib-ledger-list">
            {ledger
              .slice()
              .sort((a, b) => new Date(b.timestamp || b.createdAt || b.date || 0) - new Date(a.timestamp || a.createdAt || a.date || 0))
              .slice(0, 40)
              .map((tx) => {
                const ts = tx.timestamp || tx.date || tx.createdAt;
                const txDate = ts ? new Date(ts).toLocaleString() : 'Unknown';
                const amount = Number(tx.amount || 0);
                const txId = String(tx.txId || tx.hash || tx.transactionId || '').slice(0, 10);
                const studentRoll = tx.studentRoll || tx.studentId || '—';
                const bookName = tx.bookName || 'Book';
                return (
                  <div key={`${txId}-${studentRoll}`} className="lib-ledger-card lib-credit">
                    <div className="lib-ledger-top">
                      <div className="lib-status">CREDIT RECEIVED</div>
                      <div className="lib-amount earned">+{amount} ED</div>
                    </div>
                    <div className="lib-ledger-middle">
                      <div className="lib-title-small">+{amount} ED received from <strong>{studentRoll}</strong></div>
                      <div className="lib-time">{txDate}</div>
                    </div>
                    <div className="lib-time" style={{ marginTop: 4 }}>Book: <strong>{bookName}</strong></div>
                    <div className="lib-time" style={{ marginTop: 4 }}>Reason: Late return penalty</div>
                    <div className="lib-ledger-footer">
                      <span className="lib-verified">✓ Blockchain verified</span>
                      <span className="lib-txid">Hash: {txId || '—'}</span>
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          <div className="lib-muted">No library history yet</div>
        )}
      </div>
    </div>
  );
}
