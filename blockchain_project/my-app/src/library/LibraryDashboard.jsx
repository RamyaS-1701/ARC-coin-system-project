import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './LibraryDashboard.css';

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

export default function LibraryDashboard() {
  const navigate = useNavigate();
  const [creditedAmount, setCreditedAmount] = useState(null);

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
    </div>
  );
}
