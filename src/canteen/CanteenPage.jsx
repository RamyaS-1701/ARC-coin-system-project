import React, { useEffect, useRef, useState } from "react";
import { saveCanteenTransaction } from "../services/canteenTransactions";
import './CanteenPage.css';
import './CanteenScanner.css';


// Simple Canteen Page: left = menu, right = scanner & student details
// Uses html5-qrcode UMD bundle (loaded at runtime) to scan student ID barcodes.

export default function CanteenPage() {
  // Default menu items
  const defaultMenu = [
    { id: 'veg-manchurian', name: 'Veg Manchurian', price: 39, img: '' },
    { id: 'sandwich', name: 'Veg Sandwich', price: 10, img: '' },
    { id: 'juice', name: 'Orange Juice', price: 6, img: '' },
    { id: 'cookies', name: 'Cookies', price: 4, img: '' },
    { id: 'pizza', name: 'Slice Pizza', price: 15, img: '' },
  ];

  // Initialize menu from localStorage, fallback to default
  const [menu, setMenu] = useState(() => {
    try {
      const saved = localStorage.getItem('canteen_menu');
      return saved ? JSON.parse(saved) : defaultMenu;
    } catch (e) {
      console.warn('Failed to load menu from localStorage:', e);
      return defaultMenu;
    }
  });

  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [editingPrice, setEditingPrice] = useState('');
  const [canteenAmount, setCanteenAmount] = useState(null);

  // Save menu to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem('canteen_menu', JSON.stringify(menu));
    } catch (e) {
      console.warn('Failed to save menu to localStorage:', e);
    }
  }, [menu]);

  // Fetch canteen credited amount from server
  async function fetchCanteenAmount(){
    try{
      const res = await fetch(`${API_BASE}/api/canteen/${encodeURIComponent(CANTEEN_ID)}`);
      if (!res.ok) return;
      const j = await res.json();
      // If server returned HTTP 409 for tamper on modify routes, handle gracefully
      if (j && j.tampered) {
        setTampered(true);
        const chain = typeof j?.chainAmount === 'number' ? j.chainAmount : j?.chainAmount ?? null;
        setChainAmount(chain);
        setCanteenAmount(chain);
        setMessage('Security Alert: Canteen value was modified in DB. Blockchain blocked the change. Please resync.');
        setTimeout(()=>setMessage(''),5000);
        return;
      }
      // If backend reports tamper, do not show modified DB value; show authoritative chain amount and alert admin
      if (j?.tampered) {
        setTampered(true);
        const chain = typeof j?.chainAmount === 'number' ? j.chainAmount : j?.chainAmount ?? null;
        setChainAmount(chain);
        // Do not display the possibly-modified DB value on dashboard. Show chain amount instead (authoritative) when available.
        setCanteenAmount(chain);
        setMessage('Security Alert: Someone attempted to change the canteen amount. Blockchain prevented the update. Please resync to original value.');
          setMessage('Security Alert: Canteen value was modified in DB. Blockchain blocked the change. Please resync.');
        setTimeout(()=>setMessage(''), 5000);
        return;
      }
      const amt = j?.canteen?.amount_credited ?? null;
      setCanteenAmount(amt);
    }catch(e){
      // ignore network errors for now
      console.debug('fetchCanteenAmount error', e);
    }
  }

  // transactions state - WALLET HISTORY (ONLY credit transactions)
  const [walletTransactions, setWalletTransactions] = useState([]);
  // combined canteen transactions (credits + debits)
  const [canteenTransactions, setCanteenTransactions] = useState([]);

  // helper to format timestamps nicely
  function formatDate(ts) {
    try {
      const d = new Date(ts);
      return d.toLocaleString();
    } catch (e) {
      return String(ts);
    }
  }

  // explorer base (optional) - set VITE_TX_EXPLORER to enable 'Open' links
  const EXPLORER_BASE = import.meta.env.VITE_TX_EXPLORER || '';

  function shortHash(h) {
    if (!h) return '';
    const s = String(h);
    if (s.length > 12) return `${s.slice(0,8)}…${s.slice(-4)}`;
    return s;
  }

  async function copyTxHash(hash) {
    if (!hash) return;
    const text = String(hash);
    // try clipboard API
    try {
      if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        // fallback: textarea
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setMessage(`Copied ${shortHash(text)}`);
      setTimeout(()=>setMessage(''), 1400);
    } catch (e) {
      console.debug('copy failed', e);
      setMessage('Copy failed');
      setTimeout(()=>setMessage(''), 1400);
    }
  }

  // ============================================================================
  // CANTEEN WALLET HISTORY - FETCH ONLY CREDIT TRANSACTIONS FROM ALL STUDENTS
  // ============================================================================
  // This fetches ONLY incoming credit transactions to canteen
  // Shows: "Received 6 ED from MCA101", "Received 8 ED from MBA101", etc.
  // Does NOT show individual student debit transactions
  // ============================================================================
  async function fetchCanteenWalletHistory(limit = 200) {
    try {
      const url = `${API_BASE}/api/canteen/wallet/${CANTEEN_ID}?limit=${limit}`;
      const res = await fetch(url);
      let list = [];
      if (res.ok) {
        const j = await res.json();
        if (j.success && Array.isArray(j.transactions)) {
          list = j.transactions;
        } else if (Array.isArray(j)) {
          list = j;
        }
      } else {
        console.debug('fetchCanteenWalletHistory non-ok', res.status);
      }

      if (!list || list.length === 0) {
        const fallbackUrl = `${API_BASE}/api/admin/transactions?createdBy=canteen&limit=${limit}`;
        const fallbackRes = await fetch(fallbackUrl);
        if (fallbackRes.ok) {
          const fallbackJson = await fallbackRes.json();
          if (fallbackJson.success && Array.isArray(fallbackJson.transactions)) {
            list = fallbackJson.transactions;
          }
        }
      }

      const creditOnly = (list || [])
        .filter(tx => tx && tx.studentRoll && Number(tx.amount ?? tx.creditAmount ?? 0) > 0 && ((String(tx.role || '').toLowerCase() === 'canteen') || (String(tx.createdBy || '').toLowerCase() === 'canteen') || Boolean(tx.meta?.canteenId)))
        .map(tx => ({ ...tx, type: 'credit', direction: 'credit' }));
      setWalletTransactions(creditOnly);
    } catch (e) {
      console.debug('fetchCanteenWalletHistory error', e);
    }
  }

  // Poll wallet history periodically and keep combined credits+debits list sorted
  useEffect(() => {
    fetchCanteenWalletHistory();
    const ivWallet = setInterval(fetchCanteenWalletHistory, 8000);
    return () => {
      clearInterval(ivWallet);
    };
  }, []);

  useEffect(() => {
    const handleTransactionUpdate = () => {
      fetchCanteenWalletHistory();
      fetchCanteenAmount();
    };

    const handleStorageEvent = (event) => {
      if (event.key === 'educoin:canteenTransactionUpdated') {
        handleTransactionUpdate();
      }
    };

    window.addEventListener('educoinCanteenTransactionUpdated', handleTransactionUpdate);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      window.removeEventListener('educoinCanteenTransactionUpdated', handleTransactionUpdate);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  // Fetch canteen wallet balance on mount and periodically refresh
  useEffect(() => {
    fetchCanteenAmount();
    const ivCanteen = setInterval(fetchCanteenAmount, 5000);
    return () => {
      clearInterval(ivCanteen);
    };
  }, []);

  // Combine credits (walletTransactions) with any future debits (currently none) and sort by time desc
  useEffect(() => {
    // Placeholder for future canteen debits; keep empty for now
    const debits = [];

    const credits = (walletTransactions || []).map(tx => ({
      id: tx.txID || tx.txId || tx.id || tx._id || Math.random().toString(36).slice(2),
      direction: 'credit',
      amount: Number(tx.amount ?? tx.creditAmount ?? tx.debitAmount ?? 0),
      studentRoll: tx.studentRoll,
      items: tx.items || [],
      description: Array.isArray(tx.items) && tx.items.length
        ? tx.items.map(it => `${it.quantity}x ${it.itemName || it.name || 'Item'}`).join(', ')
        : (tx.description || 'Payment received'),
      timestamp: tx.timestamp || tx.date || tx.createdAt || Date.now(),
      verified: true
    }));

    const combined = [...credits, ...debits].sort((a, b) => {
      const ta = new Date(a.timestamp).getTime();
      const tb = new Date(b.timestamp).getTime();
      return tb - ta;
    });
    setCanteenTransactions(combined);
  }, [walletTransactions]);

  const [cart, setCart] = useState({});
  const [showScanner, setShowScanner] = useState(false);
  const [student, setStudent] = useState(null);
  const [message, setMessage] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [fetchedData, setFetchedData] = useState(null);
  const scannerRef = useRef(null);
  const scannerInstanceRef = useRef(null);
  const scanLockRef = useRef(false); // Lock to prevent duplicate scans during processing
  const [isCharging, setIsCharging] = useState(false);
  const [manualStudentId, setManualStudentId] = useState(''); // For manual student ID entry

  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);
  // Canteen document id to credit on successful payment. Override with Vite env VITE_CANTEEN_ID
  const CANTEEN_ID = import.meta.env.VITE_CANTEEN_ID || 'can001';

  const total = Object.keys(cart).reduce((sum, id) => {
    const qty = cart[id] || 0;
    const item = menu.find(m => m.id === id);
    return sum + (item ? item.price * qty : 0);
  }, 0);

  // Wallet helpers
  async function getStudentWallet(studentId) {
    const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error('Failed to fetch student wallet');
    const js = await res.json();
    // Use totalCoins (wallet_balance + coins) if available so canteen purchases use parent wallet first
    const total = (typeof js.totalCoins === 'number') ? js.totalCoins : (Number(js.coins || 0) + Number(js.wallet_balance || 0));
    if (!Number.isFinite(total)) throw new Error('Invalid wallet balance');
    return total;
  }

  async function updateStudentWallet(studentId, amount) {
    const items = buildItemsFromCart();
    const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(studentId)}/deduct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalAmount: amount, discountAmount: amount, items, canteenId: CANTEEN_ID })
    });
    const js = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = js.message || 'Charge failed';
      throw new Error(msg);
    }
    if (js && js.tampered) {
      throw new Error('Security Alert: Canteen value was modified. Purchase blocked.');
    }
    return { updatedStudent: js.student || js, transaction: js.transaction };
  }

  async function updateCanteenWallet(amountToAdd = 0) {
    setCanteenAmount((prev) => {
      const base = Number(prev ?? 0);
      if (!Number.isFinite(base)) return amountToAdd;
      return base + Number(amountToAdd || 0);
    });
    try { await fetchCanteenAmount(); } catch (e) { /* ignore refresh errors */ }
  }

  async function saveTransactionToLedger(tx) {
    // Ledger persistence is already handled in the backend deduct endpoint; return tx for UI use.
    return tx || null;
  }

  async function processCanteenPurchase(studentId, itemsTotal, itemsList = buildItemsFromCart()) {
    const amount = Number(itemsTotal || 0);
    if (!studentId) { setMessage('Missing student id'); return; }
    if (!amount || amount <= 0) { setMessage('Total must be greater than 0'); return; }
    
    setIsCharging(true);
    setMessage('Processing payment...');
    try {
      const currentBalance = await getStudentWallet(studentId);
      if (currentBalance < amount) {
        setMessage('Insufficient balance');
        setIsCharging(false);
        return;
      }

      const { updatedStudent, transaction } = await updateStudentWallet(studentId, amount);
      await updateCanteenWallet(amount);
      await saveTransactionToLedger(transaction || { studentId, amount, totalAmount: amount, items: itemsList });
      try {
        await saveCanteenTransaction({
          txHash: transaction?.txID || transaction?._id || transaction?.id || transaction?.txHash,
          studentId,
          items: itemsList,
          subtotal: amount,
          status: 'Verified'
        });
      } catch (e) {
        console.error('Failed to persist canteen transaction to Firestore', e);
      }

      // Keep the canteen history UI up to date immediately.
      const newCreditTx = {
        txID: transaction?.txID || transaction?._id || transaction?.txId || transaction?.id || Math.random().toString(36).slice(2),
        id: transaction?.txID || transaction?._id || transaction?.txId || transaction?.id || Math.random().toString(36).slice(2),
        direction: 'credit',
        amount: Number(transaction?.amount ?? transaction?.creditAmount ?? amount),
        creditAmount: Number(transaction?.creditAmount ?? transaction?.amount ?? amount),
        studentRoll: transaction?.studentRoll || studentId,
        studentName: transaction?.studentName || '',
        items: transaction?.items || itemsList,
        description: transaction?.description || `Received ${amount} ED from ${studentId}`,
        timestamp: transaction?.timestamp || new Date().toISOString(),
        status: transaction?.status || 'completed',
        type: 'credit',
        role: 'canteen'
      };
      setWalletTransactions(prev => [newCreditTx, ...(prev || [])]);
      setCanteenTransactions(prev => [newCreditTx, ...(prev || [])]);

      const nextCoins = typeof updatedStudent?.coins === 'number' ? updatedStudent.coins : currentBalance - amount;
      const nextWallet = typeof updatedStudent?.wallet_balance === 'number' ? updatedStudent.wallet_balance : (typeof updatedStudent?.wallet_balance === 'undefined' ? null : updatedStudent.wallet_balance);
      const nextTotal = (typeof updatedStudent?.totalCoins === 'number') ? updatedStudent.totalCoins : (Number(nextCoins || 0) + Number(nextWallet || 0));
      setStudent(prev => prev ? { ...prev, coins: nextCoins, wallet_balance: nextWallet, totalCoins: nextTotal } : { id: studentId, coins: nextCoins, wallet_balance: nextWallet, totalCoins: nextTotal });
      setMessage(`✅ Purchase completed. Paid ${amount} educoins.`);
      await fetchCanteenWalletHistory();
      try { localStorage.setItem('educoin:canteenTransactionUpdated', Date.now().toString()); } catch (e) { }
      try { window.dispatchEvent(new Event('educoinCanteenTransactionUpdated')); } catch (e) { }
      try {
        const updatedStudentPayload = { coins: nextCoins, roll: studentId };
        if (updatedStudent?._id) updatedStudentPayload._id = updatedStudent._id;
        else if (student?._id) updatedStudentPayload._id = student._id;
        window.dispatchEvent(new CustomEvent('studentUpdated', { detail: { student: updatedStudentPayload } }));
      } catch (e) { }
      setCart({});
      setTimeout(() => {
        closeScanner();
        setMessage('');
        setIsCharging(false);
      }, 1800);
    } catch (err) {
      console.error(err);
      setMessage(err?.message || 'Payment failed');
      setIsCharging(false);
    }
  }

  function buildItemsFromCart() {
    const ids = Object.keys(cart).filter(k => cart[k] && cart[k] > 0);
    const items = ids.map(id => {
      const menuItem = menu.find(m => m.id === id) || { name: id, price: 0 };
      const quantity = Number(cart[id] || 0);
      const price = Number(menuItem.price || 0);
      const subtotal = quantity * price;
      return { name: menuItem.name || id, price, quantity, subtotal };
    }).filter(it => it.quantity > 0);
    return items;
  }

  function addItem(id) {
    setCart(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  }

  function addMenuItem() {
    const name = (newItemName || '').trim();
    const price = Number(newItemPrice || 0);
    if (!name || !price || price <= 0) return setMessage('Enter valid name and price');
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setMenu(prev => ([...prev, { id, name, price, img: '' }]));
    setNewItemName(''); setNewItemPrice('');
    setMessage('Item added');
    setTimeout(()=>setMessage(''),1500);
  }

  function startEdit(item){
    setEditingId(item.id);
    setEditingName(item.name);
    setEditingPrice(String(item.price));
  }

  function saveEdit(id){
    const name = (editingName||'').trim();
    const price = Number(editingPrice||0);
    if (!name || !price) return setMessage('Invalid edit');
    setMenu(prev => prev.map(it => it.id===id? {...it, name, price}: it));
    setEditingId(null); setEditingName(''); setEditingPrice('');
    setMessage('Item updated'); setTimeout(()=>setMessage(''),1500);
  }

  function deleteItem(id){
    setMenu(prev => prev.filter(it=>it.id!==id));
    setCart(prev=>{ const next = {...prev}; delete next[id]; return next; });
    setMessage('Item removed'); setTimeout(()=>setMessage(''),1500);
  }

  function removeItem(id) {
    setCart(prev => {
      const next = { ...prev };
      if (!next[id]) return prev;
      next[id] = next[id] - 1;
      if (next[id] <= 0) delete next[id];
      return next;
    });
  }

  // Cleanup scanner on unmount
  useEffect(() => {
    return () => {
      if (scannerInstanceRef.current) {
        try { scannerInstanceRef.current.clear(); } catch (e) { /* ignore */ }
      }
      const container = document.getElementById('canteen-page-scanner');
      if (container) container.innerHTML = '';
    };
  }, []);

  // helper: stop any leftover media streams inside the scanner container
  function stopLeftoverStreams(container) {
    if (!container) return;
    const vids = container.querySelectorAll('video');
    vids.forEach((v) => {
      try {
        const s = v.srcObject;
        if (s && s.getTracks) {
          s.getTracks().forEach((t) => {
            try { t.stop(); } catch (er) { /* ignore */ }
          });
        }
      } catch (er) { /* ignore */ }
      try { v.remove(); } catch (er) { /* ignore */ }
    });
  }

  // Close scanner safely: clear instance, stop streams, empty container, then hide UI
  function closeScanner(delay = 0) {
    try {
      if (scannerInstanceRef.current) {
        try { scannerInstanceRef.current.clear(); } catch (e) { /* ignore */ }
        scannerInstanceRef.current = null;
      }
    } catch (e) { /* ignore */ }

    try {
      const container = document.getElementById('canteen-page-scanner');
      if (container) {
        stopLeftoverStreams(container);
        try { container.innerHTML = ''; } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }

    if (delay && delay > 0) {
      setTimeout(() => setShowScanner(false), delay);
    } else {
      setShowScanner(false);
    }
  }

  async function startScanner() {
    setMessage('');
    setStudent(null);
    setScanning(true);
    setScanSuccess(false);
    setFetchedData(null);

    // load UMD bundle if needed
    if (typeof window.Html5QrcodeScanner === 'undefined') {
      try {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          // Load from node_modules first (available during dev)
          s.src = '/node_modules/html5-qrcode/html5-qrcode.min.js';
          s.async = true;
          s.onload = () => resolve();
          s.onerror = async () => {
            // Fallback to CDN if node_modules not available (production)
            console.warn('Local copy unavailable, falling back to CDN');
            const cdn = document.createElement('script');
            cdn.src = 'https://unpkg.com/html5-qrcode@2.3.7/html5-qrcode.min.js';
            cdn.async = true;
            cdn.onload = () => resolve();
            cdn.onerror = (e) => reject(e);
            document.head.appendChild(cdn);
          };
          document.head.appendChild(s);
        });
      } catch (e) {
        console.error('Failed to load html5-qrcode library', e);
        setMessage('Failed to load scanner library. Please check your internet connection or ensure backend is running.');
        setScanning(false);
        setShowScanner(false);
        return;
      }
    }

    const Html5QrcodeScanner = window.Html5QrcodeScanner;
    const container = document.getElementById('canteen-page-scanner');
    if (container) container.innerHTML = '';

    const config = { fps: 10, qrbox: { width: 300, height: 200 } };
    const scanner = new Html5QrcodeScanner('canteen-page-scanner', config, false);
    scannerInstanceRef.current = scanner;

    const onScanSuccess = async (decodedText) => {
      try {
        // stop scanner UI while processing
        try { await scanner.clear(); } catch (e) { /* ignore */ }

        const studentId = decodedText.trim();
        setMessage('Fetching student...');
        const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(studentId)}`);
        if (!res.ok) {
          setMessage('Student not found');
          setTimeout(() => closeScanner(), 1500);
          return;
        }
        const data = await res.json();
        const name = data.name || '(no name)';
        const dept = data.department || data.dept || '(no dept)';
        const coins = typeof data.coins === 'number' ? data.coins : Number(data.coins || 0);
        const wallet_balance = typeof data.wallet_balance === 'number' ? data.wallet_balance : Number(data.wallet_balance || 0);
        const totalCoins = (typeof data.totalCoins === 'number') ? data.totalCoins : (coins + wallet_balance);
        // Always include imageUrl and balances in fetchedData and student
        const studentObj = { id: studentId, name, department: dept, coins, wallet_balance, totalCoins, imageUrl: data.imageUrl };
        setFetchedData(studentObj);
        setMessage('✅ Student loaded');
        setScanning(false);
        setScanSuccess(true);

        // stop scanner camera streams
        try {
          const container = document.getElementById('canteen-page-scanner');
          if (container) {
            const vids = container.querySelectorAll('video');
            vids.forEach(v => {
              try { const s = v.srcObject; s && s.getTracks && s.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); } catch (e) {}
              try { v.remove(); } catch (e) {}
            });
          }
        } catch (e) { /* ignore */ }

        // after brief highlight show details (do NOT auto-deduct)
        setTimeout(() => {
          setStudent(studentObj);
          setScanSuccess(false);
          setFetchedData(null);
        }, 1000);
      } catch (err) {
        console.error(err);
        setMessage('Error during scan process');
            setTimeout(() => closeScanner(), 2000);
      }
    };

    const onScanFailure = (err) => {
      // ignore per-frame failures
    };

    scanner.render(onScanSuccess, onScanFailure);
  }

  function openScanner() {
    setShowScanner(true);
    // start async
    setTimeout(() => startScanner(), 50);
  }

  // Handle manual student ID entry
  async function handleManualStudentId() {
    const studentIdInput = (manualStudentId || '').trim();
    if (!studentIdInput) {
      setMessage('Please enter a student ID');
      return;
    }
    setMessage('Processing...');
    setManualStudentId('');
    try {
      const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(studentIdInput)}`);
      if (!res.ok) {
        setMessage('Student not found');
        return;
      }
      const data = await res.json();
      const name = data.name || '(no name)';
      const dept = data.department || data.dept || '(no dept)';
      const coins = typeof data.coins === 'number' ? data.coins : Number(data.coins || 0);
      const wallet_balance = typeof data.wallet_balance === 'number' ? data.wallet_balance : Number(data.wallet_balance || 0);
      const totalCoins = (typeof data.totalCoins === 'number') ? data.totalCoins : (coins + wallet_balance);
      const studentObj = { id: studentIdInput, name, department: dept, coins, wallet_balance, totalCoins, imageUrl: data.imageUrl };
      setStudent(studentObj);
      setMessage('✅ Student loaded');
    } catch (err) {
      console.error(err);
      setMessage('Error fetching student');
    }
  }

  return (
    <div className="p-6 canteen-page" style={{ position: 'relative' }}>
      {/* Dashboard tile: Total Educoins credited from verified blockchain transactions */}
      <div style={{ position: 'fixed', top: 10, right: 20, background: '#f0f9ff', padding: '10px 20px', borderRadius: 10, fontWeight: 'bold', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', color: '#007bff', zIndex: 60 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span role="img" aria-label="coins">💰</span>
          <div>
            <div style={{ fontSize: 13 }}>Canteen Wallet</div>
            <div style={{ fontWeight: 'bold', fontSize: 16 }}>{`Canteen Wallet: ${typeof canteenAmount === 'number' ? canteenAmount : 0} ED`}</div>
          </div>
        </div>
      </div>
      <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 canteen-grid">
        <div className="bg-white rounded-lg shadow p-4 canteen-card">
          <h2 className="text-lg font-semibold mb-3">Menu</h2>

          {/* Add item form */}
          <div className="mb-3 flex gap-2">
            <input placeholder="Item name" value={newItemName} onChange={(e)=>setNewItemName(e.target.value)} className="border rounded p-2 flex-1" />
            <input placeholder="Price" value={newItemPrice} onChange={(e)=>setNewItemPrice(e.target.value)} type="number" className="border rounded p-2 w-28" />
            <button disabled={false} onClick={addMenuItem} className="px-3 py-2 bg-green-600 text-white rounded">Add</button>
          </div>

          <div className="space-y-3">
            {menu.map(item => (
              <div key={item.id} className="flex items-center justify-between p-2 border rounded menu-item">
                {item.img ? (
                  <img src={item.img} alt={item.name} style={{ width: 96, height: 64, objectFit: 'cover', borderRadius: 8, marginRight: 12 }} />
                ) : null}
                <div className="meta" style={{flex:1}}>
                  {editingId === item.id ? (
                    <div className="flex gap-2 items-center">
                      <input value={editingName} onChange={(e)=>setEditingName(e.target.value)} className="border rounded p-1 flex-1" />
                      <input value={editingPrice} onChange={(e)=>setEditingPrice(e.target.value)} type="number" className="border rounded p-1 w-24" />
                    </div>
                  ) : (
                    <>
                      <div className="font-medium">{item.name}</div>
                      <div className="text-sm text-gray-500 price">{item.price} educoins</div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 qty-controls">
                  <button className="px-3 py-1 bg-gray-100 rounded" onClick={() => removeItem(item.id)}>-</button>
                  <div className="w-8 text-center">{cart[item.id] || 0}</div>
                  <button className="px-3 py-1 bg-blue-600 text-white rounded primary" onClick={() => addItem(item.id)}>+</button>

                  {/* Edit / Save / Cancel / Delete controls */}
                  {editingId === item.id ? (
                    <>
                      <button onClick={()=>saveEdit(item.id)} className="px-3 py-1 bg-indigo-600 text-white rounded">Save</button>
                      <button onClick={()=>{ setEditingId(null); setEditingName(''); setEditingPrice(''); }} className="px-3 py-1 border rounded">Cancel</button>
                    </>
                  ) : (
                    <>
                      <button disabled={false} onClick={()=>startEdit(item)} className="px-3 py-1 border rounded">Edit</button>
                      <button disabled={false} onClick={()=>deleteItem(item.id)} className="px-3 py-1 bg-red-600 text-white rounded">Delete</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          {/* inline canteen total removed — dashboard tile shows this information */}
          <div className="mt-4 p-3 border rounded bg-gray-50">
            <div className="flex justify-between total-box">
              <div className="font-medium">Total</div>
              <div className="font-semibold">{total} educoins</div>
            </div>
            <div className="mt-3">
              <button
                disabled={total<=0}
                onClick={openScanner}
                className={`scan-button ${total>0 ? 'enabled' : 'disabled'} ${total>0 ? 'bg-green-600 text-white' : 'bg-gray-300 text-gray-600'}`}
                title={total>0 ? 'Open the scanner' : 'Add items to enable scanning'}
              >
                Scan ID
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-4 canteen-card">
          <h2 className="text-lg font-semibold mb-3">Scanner</h2>
          <div>
            {showScanner ? (
              <div>
                <div className="scanner-viewport">
                  <div id="canteen-page-scanner" className="rounded overflow-hidden scanner-box" style={{ width: 360 }} />
                  <div className="scanner-overlay">
                    <div className="edge-overlay" />
                    <div className={`scanner-frame ${scanSuccess ? 'success' : ''}`}>
                      <div className={`scan-line ${scanning && !scanSuccess ? 'animating' : ''}`} />
                      <div className="hint">{scanning && !scanSuccess ? 'Scanning...' : ''}</div>
                    </div>
                  </div>
                </div>
                <div className="mt-3 text-sm scanner-message">
                  {message && (
                    <div className="text-gray-700">
                      {message}
                    </div>
                  )}
                </div>
                        {student && (
                          <div className="mt-3 p-3 bg-gray-50 rounded student-card">
                            {student.imageUrl && (
                              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
                                <img
                                  src={student.imageUrl}
                                  alt="Student"
                                  style={{ width: 90, height: 90, borderRadius: '50%', objectFit: 'cover', border: '2px solid #e5e7eb' }}
                                />
                              </div>
                            )}
                            <div className="name">{student.name}</div>
                            <div className="dept text-sm text-gray-500">{student.department}</div>
                            <div className="mt-3">
                              <button
                                disabled={isCharging || total<=0}
                                onClick={async () => {
                                  await processCanteenPurchase(student.id, total, buildItemsFromCart());
                                  window.alert('Payment confirmed');
                                }}
                                className={`mt-2 px-3 py-1 rounded ${isCharging ? 'bg-gray-300 text-gray-600' : 'bg-blue-600 text-white'}`}
                                title="Confirm this payment"
                              >
                                {isCharging ? 'Processing...' : `Confirm Payment (${total} educoins)`}
                              </button>
                            </div>
                          </div>
                        )}
                <div className="mt-3">
              <button onClick={() => closeScanner()} className="px-3 py-1 border rounded">Close Scanner</button>
                </div>
              </div>
            ) : (
              <div className="text-sm text-gray-500">Click <span className="font-medium">Scan ID</span> on the left to open the scanner.</div>
            )}
          </div>
          
          {/* Manual Student ID Entry - Only show when scanner is open */}
          {showScanner && (
            <div className="mt-6 pt-4 border-t">
              <h3 className="text-sm font-semibold mb-3">Or Enter Student ID Manually</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter student ID"
                  value={manualStudentId}
                  onChange={(e) => setManualStudentId(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleManualStudentId()}
                  className="border rounded p-2 flex-1"
                />
                <button
                  onClick={handleManualStudentId}
                  className="px-3 py-2 bg-blue-600 text-white rounded"
                  disabled={total <= 0}
                >
                  Load
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Combined canteen transactions block (credits + debits) */}
        <div className="bg-white rounded-lg shadow p-4 canteen-card ledger-column">
          <h2 className="text-lg font-semibold mb-3">💼 Canteen Transactions (Credits & Debits)</h2>
          <p className="text-sm text-gray-600 mb-3">Only canteen-role transactions; latest first</p>
          <div className="ledger-list" role="region" aria-label="Canteen transactions">
            {canteenTransactions && canteenTransactions.length > 0 ? (
              canteenTransactions.map(tx => {
                const signColor = tx.direction === 'debit' ? '#991b1b' : '#059669';
                const sign = tx.direction === 'debit' ? '−' : '+';
                const amount = Number(tx.amount || 0);
                const items = tx.items || [];
                const studentRoll = tx.studentRoll || (tx.direction === 'credit' ? 'Unknown' : '—');
                const studentName = tx.studentName || '';

                return (
                  <div key={tx.id} className={`ledger-card ${tx.direction === 'credit' ? 'ledger-credit' : ''}`}>
                    <div className="ledger-top" style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                      <div className="ledger-id-wrap" style={{display:'flex', alignItems:'center', gap:8}}>
                        <div className="ledger-id">{shortHash(tx.id)}</div>
                        <span className="tx-chip" style={{fontSize:12, color:'#6b7280'}}>{tx.direction === 'debit' ? 'Debit' : 'Credit'}</span>
                      </div>
                      <div className="ledger-amount transaction-amount" style={{color: signColor, fontWeight:'bold'}}>{sign}{amount} ED</div>
                    </div>

                    <div className="ledger-middle" style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginTop: 8}}>
                      <div style={{minWidth:0, flex: 1}}>
                        {tx.direction === 'credit' ? (
                          <div className="ledger-meta" style={{fontWeight:600, marginBottom: 4}}>
                            🎓 From: <span style={{color: '#2563eb'}}>{studentName ? `${studentName} (${studentRoll})` : studentRoll}</span>
                          </div>
                        ) : (
                          <div className="ledger-meta" style={{fontWeight:600, marginBottom: 4}}>
                            📤 Canteen Expense
                          </div>
                        )}

                        {Array.isArray(items) && items.length > 0 ? (
                          <ul style={{ margin: '6px 0 0', paddingLeft: 16 }}>
                            {items.map((it, idx) => (
                              <li key={idx} style={{ fontSize: 13 }}>
                                • {it.itemName || it.name || 'Item'} — {it.quantity} × {it.price} ED{it.quantity && it.price ? ` = ${it.quantity * it.price} ED` : ''}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="ledger-action" style={{color:'#374151', fontSize:13, marginTop: 4}}>
                            {tx.description}
                          </div>
                        )}
                      </div>
                      <div className="ledger-time" style={{fontSize: 12, color: '#6b7280', marginLeft: 8}}>
                        {formatDate(tx.timestamp)}
                      </div>
                    </div>

                    <div className="ledger-footer" style={{marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                      <span className="verified" style={{color: '#059669', fontSize: 13, fontWeight: 600}}>✔✔ Verified</span>
                      <span style={{fontSize: 12, color: '#6b7280'}}>Canteen {tx.direction === 'debit' ? 'Debit' : 'Credit'}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{padding: 16, textAlign: 'center', color: '#9ca3af'}}>No transactions yet</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
