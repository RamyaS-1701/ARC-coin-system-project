import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

export default function ReturnedList() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [dueToday, setDueToday] = useState([]);
  const [error, setError] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [scannedStudent, setScannedStudent] = useState(null);
  const [scannedIssued, setScannedIssued] = useState(null);
  const scannerInstanceRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/library/issued?active=true`);
        if (!res.ok) throw new Error('Failed to fetch issued records');
        const json = await res.json();
        const issuedArr = Array.isArray(json) ? json : (json.issued || json.data || []);

        const todayStart = new Date();
        todayStart.setHours(0,0,0,0);
        const msPerDay = 1000*60*60*24;

        // compute daysOverdue = today - returnDate (0 if due today, >0 if overdue)
        const mapped = (issuedArr || []).map(item => {
          if (!item || !item.returnDate) return null;
          const rd = new Date(item.returnDate);
          const rdStart = new Date(rd.getFullYear(), rd.getMonth(), rd.getDate());
          const daysOverdue = Math.floor((todayStart - rdStart) / msPerDay);
          return { ...item, daysOverdue };
        }).filter(Boolean);

        // select items where overdue is exactly 0 (due today)
        const due0 = mapped.filter(i => i.daysOverdue === 0);
        setDueToday(due0 || []);
      } catch (err) {
        console.error('ReturnedList load error', err);
        setError(err.message || String(err));
        setDueToday([]);
      } finally {
        setLoading(false);
      }
    }
    load();
    // if navigated with state.openScanner, open scanner after mount
    try{ if(location?.state && location.state.openScanner){ setTimeout(()=> setShowScanner(true), 120); } }catch(e){}
  }, []);

  // start scanner (html5-qrcode UMD) and handle scan success
  async function startScanner(){
    setScanMessage('');
    setScannedStudent(null);
    // load UMD bundle if needed
    if (typeof window.Html5QrcodeScanner === 'undefined') {
      try{
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = '/node_modules/html5-qrcode/html5-qrcode.min.js';
          s.async = true;
          s.onload = () => resolve();
          s.onerror = (e) => reject(e);
          document.head.appendChild(s);
        });
      }catch(e){ console.error('Failed to load scanner lib', e); setScanMessage('Scanner lib failed to load'); return; }
    }

    const Html5QrcodeScanner = window.Html5QrcodeScanner;
    const containerId = 'returned-list-scanner';
    const container = document.getElementById(containerId);
    if(container) container.innerHTML = '';

    const config = { fps: 10, qrbox: { width: 300, height: 200 } };
    const scanner = new Html5QrcodeScanner(containerId, config, false);
    scannerInstanceRef.current = scanner;

    const onScanSuccess = async (decodedText) => {
      try{
        try{ await scanner.clear(); }catch(e){}
        const studentId = String(decodedText || '').trim();
        setScanMessage('Fetching student details...');
        const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(studentId)}`);
        if(!res.ok){ setScanMessage('Student not found'); setTimeout(()=> setShowScanner(false),1500); return; }
        const j = await res.json();
        const name = j.name || j.studentName || '(no name)';
        setScannedStudent({ id: studentId, name, raw: j });
        setScanMessage('Student identified');

        // fetch active issued record for this student to show book/due/edcoins
        try{
          const issuedRes = await fetch(`${API_BASE}/api/library/issued?active=true&studentId=${encodeURIComponent(studentId)}`);
          if(issuedRes.ok){
            const issuedJson = await issuedRes.json();
            const issuedArr = Array.isArray(issuedJson) ? issuedJson : (issuedJson.issued || issuedJson.data || []);
            if(issuedArr && issuedArr.length > 0){
              const rec = issuedArr[0];
              // compute daysOverdue
              const todayStart = new Date(); todayStart.setHours(0,0,0,0);
              let daysOverdue = '';
              let returnStatus = 'PENDING';
              let statusMessage = '';
              let isReturnedOnTime = false;
              
              if(rec.returnDate){
                const rd = new Date(rec.returnDate);
                const rdStart = new Date(rd.getFullYear(), rd.getMonth(), rd.getDate());
                const msPerDay = 1000*60*60*24;
                daysOverdue = Math.floor((todayStart - rdStart) / msPerDay);
                
                // Automatically check return status
                if(rec.returned){
                  returnStatus = 'RETURNED';
                  isReturnedOnTime = daysOverdue <= 0; // returned on or before due date
                  statusMessage = isReturnedOnTime 
                    ? '✅ Book returned on time. No EduCoin deduction.' 
                    : `⚠️ Book returned late. ${Math.abs(daysOverdue)} day(s) overdue.`;
                } else {
                  // Book not yet returned
                  if(daysOverdue > 0){
                    returnStatus = 'OVERDUE';
                    statusMessage = `⚠️ Book overdue. ${daysOverdue} day(s) overdue. EduCoins will be deducted.`;
                  } else if(daysOverdue === 0){
                    returnStatus = 'DUE_TODAY';
                    statusMessage = '📋 Book due today. Please return immediately.';
                  } else {
                    returnStatus = 'UPCOMING';
                    statusMessage = `📅 Book due in ${Math.abs(daysOverdue)} day(s).`;
                  }
                }
              }
              
              setScannedIssued({ 
                ...rec, 
                daysOverdue,
                returnStatus,
                statusMessage,
                isReturnedOnTime
              });
            } else {
              setScannedIssued(null);
            }
          }
        }catch(e){ console.warn('Failed to fetch issued for scanned student', e); setScannedIssued(null); }
      }catch(err){ console.error(err); setScanMessage('Error processing scan'); setTimeout(()=> setShowScanner(false),1500); }
    };

    const onScanFailure = (err) => { /* ignore frame failures */ };
    try{ scanner.render(onScanSuccess, onScanFailure); }catch(e){ console.error('Scanner render failed', e); setScanMessage('Scanner failed to start'); }
  }

  // open scanner when showScanner becomes true
  useEffect(()=>{
    if(showScanner){ setTimeout(()=> startScanner(), 50); }
    return () => {
      if(scannerInstanceRef.current){ try{ scannerInstanceRef.current.clear(); }catch(e){} }
      const c = document.getElementById('returned-list-scanner'); if(c) c.innerHTML = '';
    };
  }, [showScanner]);

  async function confirmReturnForScanned(){
    if(!scannedStudent) return alert('No scanned student');
    // if navigation state provided an expectedIssuedId, call return on it
    const expectedIssuedId = location?.state?.expectedIssuedId;
    try{
      let issuedToReturnId = expectedIssuedId;
      if(!issuedToReturnId){
        // find active issued record for this student
        const res = await fetch(`${API_BASE}/api/library/issued?active=true&studentId=${encodeURIComponent(scannedStudent.id)}`);
        if(!res.ok) throw new Error('Failed to fetch issued records');
        const j = await res.json();
        const items = Array.isArray(j) ? j : (j.issued || j.data || []);
        if(!items || items.length === 0) return alert('No active issued record found for this student');
        issuedToReturnId = items[0]._id;
      }

      const r = await fetch(`${API_BASE}/api/library/return/${issuedToReturnId}`, { method: 'POST' });
      const jr = await r.json();
      if(!r.ok || !jr.success) return alert(jr?.message || 'Failed to return book');
      alert('Book returned successfully');
      // refresh page state: reload issued list
      window.location.reload();
    }catch(e){ console.error('Confirm return failed', e); alert('Error during return'); }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gray-50">
      <div className="bg-white rounded-2xl shadow-md p-8 max-w-4xl w-full">
        <h1 className="text-2xl font-bold mb-4">Returned / Due Today</h1>
        <p className="text-gray-600 mb-4">Students whose return date is today (due day = 0).</p>

        {showScanner ? (
          <div>
            <div id="returned-list-scanner" style={{ width: 360, marginBottom: 12 }} />
            <div style={{marginBottom:12}}>{scanMessage}</div>
            {scannedStudent ? (
              <div style={{padding:16, border:'2px solid #e6e6e6', borderRadius:12, marginBottom:16, background:'#f9fafb'}}>
                <div style={{marginBottom:8}}><strong>📌 Student ID:</strong> {scannedStudent.id}</div>
                <div style={{marginBottom:8}}><strong>👤 Name:</strong> {scannedStudent.name}</div>
                <div style={{marginBottom:12}}><strong>🏢 Department:</strong> {scannedStudent.raw?.department || scannedStudent.raw?.dept || '—'}</div>
                
                {scannedIssued ? (
                  <div style={{padding:12, background:'#fff', border:'1px solid #e5e7eb', borderRadius:8, marginBottom:12}}>
                    <div style={{marginBottom:8}}><strong>📚 Book:</strong> {scannedIssued.bookTitle || scannedIssued.bookId}</div>
                    <div style={{marginBottom:8}}><strong>📅 Issued Date:</strong> {scannedIssued.issueDate ? new Date(scannedIssued.issueDate).toLocaleDateString() : '—'}</div>
                    <div style={{marginBottom:8}}><strong>📆 Due Date:</strong> {scannedIssued.returnDate ? new Date(scannedIssued.returnDate).toLocaleDateString() : '—'}</div>
                    <div style={{marginBottom:8}}><strong>⏰ Days Overdue/Remaining:</strong> {typeof scannedIssued.daysOverdue !== 'undefined' ? String(scannedIssued.daysOverdue) : '—'}</div>
                    <div style={{marginBottom:12}}><strong>💰 EduCoins Penalty:</strong> {typeof scannedIssued.edcoins !== 'undefined' ? String(scannedIssued.edcoins) : '0'}</div>
                    
                    {/* Automatic Return Status Check */}
                    <div style={{
                      padding:12,
                      background: scannedIssued.returnStatus === 'RETURNED' && scannedIssued.isReturnedOnTime 
                        ? '#d1fae5' 
                        : scannedIssued.returnStatus === 'OVERDUE' 
                        ? '#fee2e2' 
                        : '#fef3c7',
                      border: scannedIssued.returnStatus === 'RETURNED' && scannedIssued.isReturnedOnTime 
                        ? '1px solid #6ee7b7' 
                        : scannedIssued.returnStatus === 'OVERDUE' 
                        ? '1px solid #fca5a5' 
                        : '1px solid #fcd34d',
                      borderRadius: 8,
                      marginBottom: 12,
                      fontSize: '1rem',
                      fontWeight: '600',
                      color: scannedIssued.returnStatus === 'RETURNED' && scannedIssued.isReturnedOnTime 
                        ? '#065f46' 
                        : scannedIssued.returnStatus === 'OVERDUE' 
                        ? '#991b1b' 
                        : '#78350f'
                    }}>
                      {scannedIssued.statusMessage}
                    </div>
                  </div>
                ) : (
                  <div style={{padding:12, background:'#e0f2fe', border:'1px solid #0ea5e9', borderRadius:8, marginBottom:12, color:'#0c4a6e'}}>
                    <strong>ℹ️ Info:</strong> No active issued record found for this student.
                  </div>
                )}

                <div style={{display:'flex', gap:8}}>
                  {/* Only show action buttons if there's an issued record and it's not already returned on time */}
                  {scannedIssued && !(scannedIssued.returnStatus === 'RETURNED' && scannedIssued.isReturnedOnTime) ? (
                    <>
                      {/* If book is overdue or just returned, allow penalty payment */}
                      {(scannedIssued.returnStatus === 'OVERDUE' || scannedIssued.returnStatus === 'RETURNED') && Number(scannedIssued.edcoins || 0) > 0 ? (
                        <button onClick={async () => {
                          if(!scannedStudent) return alert('No scanned student');
                          if(!scannedIssued) return alert('No issued record to process');
                          const ed = Number(scannedIssued.edcoins || 0);
                          if (ed <= 0) {
                            alert('No penalty to process');
                            return;
                          }

                          try {
                            const bookName = scannedIssued.bookTitle || scannedIssued.bookId || 'Book';
                            console.log(`Processing library penalty: ${ed} ED from ${scannedStudent.id || scannedStudent._id} for ${bookName}`);
                            
                            const penaltyRes = await fetch(`${API_BASE}/api/library/penalty-payment`, { 
                              method: 'POST', 
                              headers: { 'Content-Type': 'application/json' }, 
                              body: JSON.stringify({ 
                                studentId: scannedStudent.id || scannedStudent._id,
                                amount: ed,
                                bookName: bookName
                              }) 
                            });
                            
                            const penaltyJson = await penaltyRes.json();
                            if (!penaltyRes.ok || !penaltyJson.success) {
                              alert(penaltyJson?.message || 'Failed to process penalty payment');
                              console.error('Penalty payment error:', penaltyJson);
                              return;
                            }

                            console.log('✅ Penalty payment processed:', {
                              studentId: penaltyJson.studentId,
                              amount: penaltyJson.penaltyAmount,
                              studentBlockId: penaltyJson.studentBlockId,
                              libraryBlockId: penaltyJson.libraryBlockId
                            });

                            const retRes = await fetch(`${API_BASE}/api/library/return/${scannedIssued._id}`, { method: 'POST' });
                            const retJson = await retRes.json();
                            if (!retRes.ok || !retJson.success) {
                              alert(retJson?.message || 'Failed to mark book returned');
                              return;
                            }

                            alert(`✅ Book returned successfully!\n\n${ed} ED penalty deducted and credited to library\nStudent balance: ${penaltyJson.coins} ED`);
                            window.location.reload();
                          } catch (e) { 
                            console.error('Penalty payment error:', e); 
                            alert('Error processing penalty payment: ' + e.message); 
                          }
                        }} style={{
                          padding: '8px 16px',
                          background: '#ef4444',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontWeight: '600',
                          fontSize: '0.9rem'
                        }}>
                          💰 Deduct Penalty ({scannedIssued.edcoins} ED)
                        </button>
                      ) : null}

                      {/* If book is not returned at all, allow simple return */}
                      {scannedIssued.returnStatus !== 'RETURNED' ? (
                        <button onClick={async () => {
                          if(!scannedStudent) return alert('No scanned student');
                          if(!scannedIssued) return alert('No issued record to process');
                          
                          try {
                            const retRes = await fetch(`${API_BASE}/api/library/return/${scannedIssued._id}`, { method: 'POST' });
                            const retJson = await retRes.json();
                            if (!retRes.ok || !retJson.success) {
                              alert(retJson?.message || 'Failed to mark book returned');
                              return;
                            }

                            alert('✅ Book returned successfully!');
                            window.location.reload();
                          } catch (e) { 
                            console.error('Book return error:', e); 
                            alert('Error returning book: ' + e.message); 
                          }
                        }} style={{
                          padding: '8px 16px',
                          background: '#10b981',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontWeight: '600',
                          fontSize: '0.9rem'
                        }}>
                          ✓ Confirm Return
                        </button>
                      ) : null}
                    </>
                  ) : null}

                  <button onClick={() => { setShowScanner(false); try{ scannerInstanceRef.current && scannerInstanceRef.current.clear(); }catch(e){} }} style={{
                    padding: '8px 16px',
                    background: '#6b7280',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}>
                    ✕ Close Scanner
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : loading ? (
          <div className="text-gray-600">Loading…</div>
        ) : error ? (
          <div className="text-red-600">Error: {error}</div>
        ) : (
          <div>
            {dueToday.length === 0 ? (
              <div className="text-gray-600">No students due today.</div>
            ) : (
              <div style={{overflowX:'auto', background:'#fff', border:'1px solid #e6e6e6', borderRadius:6}}>
                <table className="issued-table" style={{width:'100%', borderCollapse:'collapse'}}>
                  <thead>
                    <tr style={{textAlign:'left', borderBottom:'1px solid #e5e7eb'}}>
                      <th style={{padding:8}}>Student</th>
                      <th style={{padding:8}}>Roll</th>
                      <th style={{padding:8}}>Book</th>
                      <th style={{padding:8}}>Issued</th>
                      <th style={{padding:8}}>Return</th>
                      <th style={{padding:8}}>Overdue (days)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dueToday.map(item => (
                      <tr key={item._id || `${item.studentId}-${item.bookId}`} style={{borderBottom:'1px solid #f3f4f6'}}>
                        <td style={{padding:8}}>{item.studentName || item.studentId}</td>
                        <td style={{padding:8}}>{item.studentId || item.studentRoll || item.roll}</td>
                          <td style={{padding:8}}>{item.bookTitle || item.bookId}</td>
                          <td style={{padding:8}}>{item.issueDate ? new Date(item.issueDate).toLocaleDateString() : ''}</td>
                          <td style={{padding:8}}>{item.returnDate ? new Date(item.returnDate).toLocaleDateString() : ''}</td>
                          <td style={{padding:8}}>{typeof item.daysOverdue !== 'undefined' ? String(item.daysOverdue) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2 mt-6">
          <button onClick={() => navigate(-1)} className="px-4 py-2 rounded bg-gray-200">Back</button>
          <button onClick={() => window.location.reload()} className="px-4 py-2 rounded bg-blue-500 text-white">Refresh</button>
        </div>
      </div>
    </div>
  );
}
