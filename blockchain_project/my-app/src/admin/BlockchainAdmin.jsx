import React, { useState } from 'react';

export default function BlockchainAdmin(){
  const [chain, setChain] = useState([]);
  const [loading, setLoading] = useState(false);
  const [validateResult, setValidateResult] = useState(null);
  const [error, setError] = useState('');

  const fetchChain = async () => {
    setLoading(true); setError('');
    try {
      const r = await fetch('/api/blockchain/transactions', { headers: { 'x-admin': '1' } });
      const js = await r.json();
      if (r.ok && js.success) {
        // Normalize raw chain array
        const raw = js.chain || js.transactions || js.data || [];

        // Strict filter: exclude attendance/educoin-credit entries and only include canteen tx types
        const filtered = (Array.isArray(raw) ? raw : []).filter(tx => {
          if (!tx) return false;
          const type = (tx.type || '').toString().toLowerCase();
          const category = (tx.category || '').toString().toLowerCase();
          const description = (tx.description || tx.title || tx.note || '').toString().toLowerCase();

          // Exclude known attendance/credit patterns
          if (type === 'educoin-attendance') return false;
          if (category === 'attendance') return false;
          if (description.includes('received attendance reward') || description.includes('attendance reward') || description.includes('educoin credited') || description.includes('educoin credited')) return false;

          // Include only explicit canteen debit transactions (exclude credits)
          if (type === 'canteen-debit') return true;

          // Legacy support: if createdBy is 'canteen' and type is debit, include
          const createdBy = (tx.createdBy || '').toString().toLowerCase();
          if (createdBy === 'canteen' && type === 'debit') return true;

          return false;
        });
        setChain(filtered);
      } else setError(js.message || js.error || 'Failed to fetch chain');
    } catch (e) { setError(String(e)); }
    setLoading(false);
  };

  const validate = async () => {
    setLoading(true); setError(''); setValidateResult(null);
    try {
      const r = await fetch('/api/blockchain/validate', { headers: { 'x-admin': '1' } });
      const js = await r.json();
      if (r.ok && js.success) setValidateResult(js.result || js);
      else setError(js.message || js.error || 'Validation failed');
    } catch (e) { setError(String(e)); }
    setLoading(false);
  };

  const exportJSON = () => {
    const data = JSON.stringify(chain, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `blockchain_${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    if (!chain || chain.length === 0) return;
    const keys = ['transactionId','timestamp','studentId','teacherId','type','amount','previousHash','currentHash'];
    const rows = [keys.join(',')];
    for (const b of chain){
      const vals = keys.map(k => {
        const v = b[k];
        if (v === null || typeof v === 'undefined') return '';
        return String(v).replace(/"/g, '""');
      });
      rows.push(vals.map(v => `"${v}"`).join(','));
    }
    const csv = rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `blockchain_${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Blockchain Admin</h2>
      <p>Fetch and audit the EduCoin blockchain. Use the buttons to fetch chain, validate integrity, and export.</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button onClick={fetchChain} disabled={loading} style={{ padding: '8px 12px' }}>Fetch Chain</button>
        <button onClick={validate} disabled={loading} style={{ padding: '8px 12px' }}>Validate Chain</button>
        <button onClick={exportJSON} disabled={!chain || chain.length===0} style={{ padding: '8px 12px' }}>Export JSON</button>
        <button onClick={exportCSV} disabled={!chain || chain.length===0} style={{ padding: '8px 12px' }}>Export CSV</button>
      </div>
      {error && <div style={{ color: 'red', marginBottom: 12 }}>{error}</div>}
      {validateResult && (
        <div style={{ marginBottom: 12 }}>
          <h4>Validation Result</h4>
          <pre style={{ background: '#f3f4f6', padding: 12 }}>{JSON.stringify(validateResult, null, 2)}</pre>
        </div>
      )}
      <div>
        <h4>Chain ({chain.length})</h4>
        <div style={{ maxHeight: 420, overflow: 'auto', border: '1px solid #e5e7eb', padding: 12, borderRadius: 6 }}>
          {chain.length === 0 ? <div style={{ color: '#6b7280' }}>No blocks loaded. Click "Fetch Chain".</div> : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: 8 }}>#</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>transactionId</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>type</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>studentId</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>teacherId</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>amount</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>timestamp</th>
                </tr>
              </thead>
              <tbody>
                {chain.map((b, i) => (
                  <tr key={b.transactionId || i} style={{ borderTop: '1px solid #f1f5f9' }}>
                    <td style={{ padding: 8 }}>{i+1}</td>
                    <td style={{ padding: 8, fontFamily: 'monospace', fontSize: 12 }}>{b.transactionId}</td>
                    <td style={{ padding: 8 }}>{b.type}</td>
                    <td style={{ padding: 8 }}>{String(b.studentId || '')}</td>
                    <td style={{ padding: 8 }}>{String(b.teacherId || '')}</td>
                    <td style={{ padding: 8 }}>{b.amount}</td>
                    <td style={{ padding: 8 }}>{new Date(b.timestamp).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
