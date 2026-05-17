import React, { useEffect, useRef, useState } from 'react';
import './StationaryDashboard.css';
import StationaryScanner from './StationaryScanner';

export default function StationaryDashboard() {
  const DEFAULT_ITEMS = [
    { id: 'pencil', name: 'Pencil', price: 2 },
    { id: 'notebook', name: 'Notebook', price: 10 },
    { id: 'pen', name: 'Ball Pen', price: 3 },
  ];

  // Load items from localStorage on mount, fallback to defaults
  const [items, setItems] = useState(() => {
    try {
      const stored = localStorage.getItem('stationaryItems');
      return stored ? JSON.parse(stored) : DEFAULT_ITEMS;
    } catch (e) {
      console.error('Error loading items from localStorage:', e);
      return DEFAULT_ITEMS;
    }
  });

  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [editingPrice, setEditingPrice] = useState('');

  const [manualStudentId, setManualStudentId] = useState('');
  const [cart, setCart] = useState({});
  function buildItemsFromCart() {
    const ids = Object.keys(cart).filter(k => cart[k] && cart[k] > 0);
    return ids.map(id => {
      const m = items.find(x => x.id === id) || { name: id, price: 0 };
      const qty = Number(cart[id] || 0);
      const price = Number(m.price || 0);
      return { name: m.name || id, itemName: m.name || id, quantity: qty, price };
    }).filter(it => it.quantity > 0);
  }
  
  // IMPROVED: Calculate total with useMemo to ensure it updates correctly
  const total = React.useMemo(() => {
    return Object.keys(cart).reduce((sum, id) => {
      const qty = Number(cart[id] || 0);
      const item = items.find(m => m.id === id);
      const price = item ? Number(item.price || 0) : 0;
      const subtotal = qty * price;
      return sum + subtotal;
    }, 0);
  }, [cart, items]);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMessage, setScannerMessage] = useState('Click Scan ID on the left to open the scanner.');
  const [currentStudent, setCurrentStudent] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [deductAmount, setDeductAmount] = useState('');
  const [stationaryAmount, setStationaryAmount] = useState(0);

  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

  // Save items to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem('stationaryItems', JSON.stringify(items));
    } catch (e) {
      console.error('Error saving items to localStorage:', e);
    }
  }, [items]);

  // CRUD handlers
  function addItem() {
    const name = (newItemName || '').trim();
    const price = Number(newItemPrice || 0);
    if (!name || !price || price <= 0) return setScannerMessage('Enter valid name and price');
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setItems(prev => ([...prev, { id, name, price }]));
    setNewItemName(''); setNewItemPrice('');
    setScannerMessage('Item added');
    setTimeout(()=>setScannerMessage(''),1500);
  }

  function startEdit(item){ setEditingId(item.id); setEditingName(item.name); setEditingPrice(String(item.price)); }
  function saveEdit(id){
    const name = (editingName||'').trim();
    const price = Number(editingPrice||0);
    if (!name || !price) return setScannerMessage('Invalid edit');
    setItems(prev => prev.map(it => it.id===id? {...it, name, price}: it));
    setEditingId(null); setEditingName(''); setEditingPrice('');
    setScannerMessage('Item updated'); setTimeout(()=>setScannerMessage(''),1500);
  }
  function deleteItem(id){ setItems(prev => prev.filter(it=>it.id!==id)); setCart(prev=>{ const next = {...prev}; delete next[id]; return next; }); setScannerMessage('Item removed'); setTimeout(()=>setScannerMessage(''),1500); }

  function incQty(id){ setCart(prev => ({ ...prev, [id]: (prev[id]||0)+1 })); }
  function decQty(id){ setCart(prev => { const next = {...prev}; if (!next[id]) return prev; next[id] = next[id]-1; if (next[id]<=0) delete next[id]; return next; }); }

  // Scanner callbacks
  function handleOpenScanner(){ setScannerOpen(true); setScannerMessage(''); }
  function handleCloseScanner(){ setScannerOpen(false); setScannerMessage('Click Scan ID on the left to open the scanner.'); }

  // Handle manual student ID entry
  async function handleManualStudentIdEntry() {
    const studentIdInput = (manualStudentId || '').trim();
    if (!studentIdInput) {
      setScannerMessage('Please enter a student ID');
      return;
    }
    setScannerMessage('Processing...');
    setManualStudentId('');
    await handleScannedId(studentIdInput);
  }

  async function handleScannedId(scannedId){
    setScannerMessage('Fetching student...');
    try{
      // Always use the main studentdetails endpoint
      let res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(scannedId)}`);
      if (!res.ok) {
        setScannerMessage('Student not found');
        return;
      }
      const j = await res.json();
      const name = j.name || j.studentName || '(no name)';
      const balance = typeof j.balance === 'number' ? j.balance : (typeof j.coins === 'number' ? j.coins : Number(j.coins || 0));
      const normalizedId = String(j.id || j._id || j.roll || scannedId || '').trim();
      setCurrentStudent({ id: normalizedId, name, balance });
      setScannerMessage('Student loaded — confirm purchase');
    } catch (err) {
      console.error(err);
      setScannerMessage('Error fetching student');
    }
  }

  async function fetchStationarySummary(){
    try{
      const res = await fetch(`${API_BASE}/api/stationary/summary`);
      if (!res.ok) return;
      const j = await res.json();
      setStationaryAmount(typeof j.amount_credited === 'number' ? j.amount_credited : Number(j.amount_credited || 0));
    } catch (err) {
      // ignore network errors for the badge
    }
  }

  useEffect(()=>{ fetchStationarySummary(); }, []);

  async function confirmPurchase(studentIdArg){
    const normalizedStudentId = String(studentIdArg ?? currentStudent?.id ?? currentStudent?.roll ?? currentStudent?._id ?? '').trim();
    const studentIdToUse = normalizedStudentId;
    if (!studentIdToUse || studentIdToUse.length < 1) {
      setScannerMessage('No valid student loaded');
      console.error('Invalid studentIdToUse:', studentIdToUse, currentStudent);
      return;
    }
    
    setProcessing(true);
    try{
      const totalAmount = total;
      const discountAmount = Number(deductAmount || 0);
      if (!totalAmount || totalAmount <= 0) {
        setScannerMessage('Add items to cart before confirming purchase');
        setProcessing(false);
        return;
      }
      if (!Number.isFinite(discountAmount) || discountAmount < 0) {
        setScannerMessage('Enter a valid discount amount');
        setProcessing(false);
        return;
      }
      if (discountAmount > totalAmount) {
        setScannerMessage('Discount cannot exceed total amount');
        setProcessing(false);
        return;
      }

      // Robust debug log for POST data
      console.log('Confirming payment:', { studentIdToUse, typeofStudentId: typeof studentIdToUse, totalAmount, discountAmount, items: buildItemsFromCart(), currentStudent });

      const res = await fetch(`${API_BASE}/confirmPayment`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: studentIdToUse, totalAmount, discountAmount, items: buildItemsFromCart() })
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(()=>({message:'Purchase failed', details: 'Could not parse error response'}));
        console.error('[StationaryDashboard] Payment error:', { status: res.status, error: errorData });
        setScannerMessage('❌ ' + (errorData.message || 'Purchase failed'));
        setProcessing(false);
        return;
      }
      
      const j = await res.json();
      console.log('[StationaryDashboard] Payment success:', j);
      // Show success alert
      const successMsg = j.message || 'Payment successful. EduCoin discount applied and payment recorded.';
      setScannerMessage('✅ ' + successMsg);
      try { window.alert('✅ SUCCESS!\n\n' + successMsg); } catch (e) { /* ignore */ }
      
      const updatedBalance = j.student && (typeof j.student.coins === 'number' ? j.student.coins : (j.student.coins || j.student.balance));
      if (typeof updatedBalance === 'number') setCurrentStudent(prev => prev ? { ...prev, balance: updatedBalance } : prev);
      fetchStationarySummary();
      setCart({});
      setScannerOpen(false);
      setCurrentStudent(null);
      setScannerMessage('');
      setProcessing(false);
      try { window.location.reload(); } catch (e) { /* ignore */ }
    } catch (err) {
      console.error(err);
      setScannerMessage('Payment failed — network error');
      setProcessing(false);
    }
  }

  // Fetch recent stationary transactions (createdBy='stationary') for right-side ledger
  const [ledger, setLedger] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  useEffect(() => {
    let mounted = true;
    const fetchLedger = async () => {
      setLedgerLoading(true);
      try {
        let r;
        try { r = await fetch(`${API_BASE}/api/admin/transactions?createdBy=stationary&limit=50`); }
        catch (e) { r = await fetch(`/api/admin/transactions?createdBy=stationary&limit=50`); }
        const j = await r.json();
        if (!mounted) return;
        setLedger(j && j.success ? (j.transactions || []) : []);
      } catch (err) {
        console.error('Failed to load stationary transactions', err);
        if (mounted) setLedger([]);
      } finally {
        if (mounted) setLedgerLoading(false);
      }
    };
    fetchLedger();
    const tid = setInterval(fetchLedger, 15000);
    return () => { mounted = false; clearInterval(tid); };
  }, [API_BASE]);

  return (
    <div className="stationary-container">
      <div className="stationary-root">
      <div className="stationary-header">
        <h2 style={{ margin: 0 }}>Stationary</h2>
        <div className="wallet-badge">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M21 7H3v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7z" stroke="#f97316" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M21 7v-2a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2" stroke="#f97316" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="17" cy="12" r="1" fill="#f97316" />
          </svg>
          <div className="wallet-amount">{stationaryAmount} educoins</div>
        </div>
      </div>
      <div className="stationary-left">
        {scannerOpen && (
          <>
            <h3>Scanner</h3>
            <StationaryScanner open={scannerOpen} onClose={handleCloseScanner} onScanned={handleScannedId} onConfirm={confirmPurchase} />
            {scannerMessage && <div className="muted">{scannerMessage}</div>}
            
            {/* Manual Student ID Entry */}
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Or Enter Student ID</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  placeholder="Enter student ID"
                  value={manualStudentId}
                  onChange={(e) => setManualStudentId(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleManualStudentIdEntry()}
                  style={{ padding: '8px 10px', border: '1px solid #e6e9ee', borderRadius: 6, flex: 1, background: '#fff' }}
                />
                <button
                  onClick={handleManualStudentIdEntry}
                  style={{ padding: '8px 12px', background: '#4f46e5', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 500 }}
                  disabled={total <= 0}
                >
                  Load
                </button>
              </div>
            </div>
          </>
        )}

        {/* Show brief student details on the left as well and allow confirming from here */}
        {currentStudent && (
          <div style={{ marginTop: 12 }}>
            <h4>Student Details</h4>
            <div style={{ padding: 10, borderRadius: 6, background: '#F8FAFC', border: '1px solid #E6EEF8' }}>
              <div>ID: {currentStudent.id}</div>
                <div>Name: {currentStudent.name}</div>
              <div style={{ marginTop: 8 }}>
                <button className="btn confirm orange" onClick={() => confirmPurchase()} disabled={processing || total <= 0}>{processing ? 'Processing...' : `Confirm Payment (total ${total}, discount ${Number(deductAmount || 0)})`}</button>
              </div>
            </div>
          </div>
        )}
      </div>

  <div className="stationary-right">
        <h2>Selected Items & Payment</h2>

        <div className="items-summary">
          <div className="add-row">
            <input placeholder="Item name" value={newItemName} onChange={e=>setNewItemName(e.target.value)} />
            <input placeholder="Price (educoins)" type="number" value={newItemPrice} onChange={e=>setNewItemPrice(e.target.value)} />
            <button onClick={addItem} className="btn btn-add">Add</button>
          </div>

          <div className="items-list">
            {items.map(item => (
              <div className="item-row" key={item.id}>
                <div className="item-meta">
                  <div className="item-name">{item.name}</div>
                  <div className="item-price">{item.price} educoins</div>
                </div>
                <div className="item-controls">
                  <button onClick={()=>decQty(item.id)} className="qty">−</button>
                  <div className="qty-display">{cart[item.id] || 0}</div>
                  <button onClick={()=>incQty(item.id)} className="qty">+</button>
                  <div className="crud">
                    {editingId === item.id ? (
                      <>
                        <button onClick={()=>saveEdit(item.id)} className="btn small">Save</button>
                        <button onClick={()=>{ setEditingId(null); setEditingName(''); setEditingPrice(''); }} className="btn small">Cancel</button>
                      </>
                    ) : (
                      <>
                        <button onClick={()=>startEdit(item)} className="btn small">Edit</button>
                        <button onClick={()=>deleteItem(item.id)} className="btn small danger">Delete</button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="total-box">
            <div>Total</div>
            <div className="total-val">{total} educoins</div>
          </div>

          <div className="actions">
            <button disabled={total<=0} onClick={handleOpenScanner} className={`btn primary ${total>0? '':'disabled'}`}>Scan ID</button>
          </div>
        </div>

            {currentStudent ? (
              <div className="student-card">
                <div className="student-name">{currentStudent.name}</div>
            
                <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <label style={{ fontSize: 13, color: '#374151' }}>EduCoin discount</label>
                  <input type="number" min="0" placeholder={String(total || 0)} value={deductAmount} onChange={e=>setDeductAmount(e.target.value)} style={{ width: 120, padding:6, borderRadius:6, border:'1px solid #E6E6E6' }} />
                </div>
                <button className="btn confirm orange" onClick={() => confirmPurchase()} disabled={processing || total <= 0}>
                  {processing ? 'Processing...' : `Confirm Payment (total ${total}, discount ${Number(deductAmount || 0)})`}
                </button>
              </div>
            ) : scannerOpen && (
              <div className="muted">Scan a student's ID to load details here.</div>
            )}
      </div>

      {/* NEW: Right-most Stationary Ledger column (matches Canteen recent transactions style) */}
      <div className="stationary-ledger">
        <h2>📒 Stationary Transactions</h2>
        {ledgerLoading ? (
          <div className="muted">Loading transactions…</div>
        ) : ledger && ledger.length > 0 ? (
          <div className="ledger-list">
            {ledger.slice(0, 30).map((tx) => {
              const ts = tx.timestamp || tx.date || tx.createdAt;
              const txDate = ts ? new Date(ts).toLocaleString() : 'Unknown';
              const items = Array.isArray(tx.items) ? tx.items : [];
              const amount = Number(tx.creditAmount || tx.amount || 0);
              const txId = String(tx.txID || tx._id || '');
              const fromRoll = tx.studentRoll || tx.roll || '';
              return (
                <div key={txId} className="ledger-card">
                  <div className="ledger-top">
                    <div className="status success">SUCCESS</div>
                    <div className="amount credit">+{amount} ED</div>
                  </div>
                  <div className="ledger-middle">
                    <div className="title">{`Stationary purchase${items.length ? ` — ${items[0].quantity || 1}x ${items[0].itemName || items[0].name || 'Item'}` : ''}`}</div>
                    <div className="time">{txDate}</div>
                  </div>
                  {fromRoll ? (<div className="time" style={{marginTop:4}}>From: <strong>{fromRoll}</strong></div>) : null}
                  {items.length > 0 && (
                    <ul className="items">
                      {items.map((it, idx) => {
                        const qty = Number(it.quantity || it.qty || 1);
                        const price = Number(it.price || 0);
                        const subtotal = qty * price;
                        return (
                          <li key={idx}>• {it.itemName || it.name} × {qty} @ {price} ED = {subtotal} ED</li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="ledger-footer">
                    <span className="verified">✓ Blockchain verified</span>
                    <span className="txid">TxID: {txId.slice(0,8)}…</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="muted">No transactions yet</div>
        )}
      </div>
      </div>
    </div>
  );
}
