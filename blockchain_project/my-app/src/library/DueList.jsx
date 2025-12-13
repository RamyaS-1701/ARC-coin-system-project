import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

export default function DueList() {
  const navigate = useNavigate();
  const [issuedList, setIssuedList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function fetchIssued(){
    setLoading(true);
    setError(null);
    try{
      const res = await fetch(`${API_BASE}/api/library/issued?active=true`);
      if(!res.ok) throw new Error('Failed to fetch issued records: ' + res.status);
      const j = await res.json();
      const arr = Array.isArray(j) ? j : (j.issued || j.data || []);
      setIssuedList(arr || []);

      // For any overdue record (returnDate before today) compute days overdue and
      // update the edcoins field in the issued_books collection to that days value (overwrite existing).
      try{
        const todayStart = new Date((new Date()).getFullYear(), (new Date()).getMonth(), (new Date()).getDate());
        const toUpdate = (arr || []).filter(it => {
          if(!it || !it.returnDate) return false;
          if(it.returned) return false;
          const rd = new Date(it.returnDate);
          const days = Math.floor((todayStart - new Date(rd.getFullYear(), rd.getMonth(), rd.getDate())) / (1000*60*60*24));
          return days > 0 && Number(it.edcoins || 0) !== days;
        });

        if(toUpdate.length > 0){
          await Promise.all(toUpdate.map(async it => {
            try{
              const rd = new Date(it.returnDate);
              const days = Math.floor((todayStart - new Date(rd.getFullYear(), rd.getMonth(), rd.getDate())) / (1000*60*60*24));
              const r = await fetch(`${API_BASE}/api/library/issued/${it._id}`, {
                method: 'PUT', headers: { 'Content-Type':'application/json' }, body: JSON.stringify({ edcoins: days })
              });
              if(r.ok){
                const jj = await r.json();
                const updated = jj.issued;
                if(updated){
                  setIssuedList(prev => (prev || []).map(p => (String(p._id) === String(updated._id) ? updated : p)));
                }
              }
            }catch(e){ console.warn('Failed to update edcoins for issued', it._id, e); }
          }));
        }
      }catch(e){ console.warn('Auto-update edcoins error', e); }
    }catch(err){
      console.error('DueList fetch error', err);
      setError(err.message || String(err));
      setIssuedList([]);
    }finally{
      setLoading(false);
    }
  }

  useEffect(()=>{ fetchIssued(); }, []);

  const todayStart = useMemo(()=>{
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  const overdue = useMemo(()=>{
    return (issuedList || []).filter(it => {
      if(!it || !it.returnDate) return false;
      // ignore already returned
      if(it.returned) return false;
      const rd = new Date(it.returnDate);
      return rd < todayStart;
    });
  }, [issuedList, todayStart]);

  const upcoming = useMemo(()=>{
    return (issuedList || []).filter(it => {
      if(!it || !it.returnDate) return false;
      if(it.returned) return false;
      const rd = new Date(it.returnDate);
      // include today and future dates
      return rd >= todayStart;
    });
  }, [issuedList, todayStart]);

  function daysOverdue(returnDate){
    try{
      const rd = new Date(returnDate);
      const diff = Math.floor((todayStart - new Date(rd.getFullYear(), rd.getMonth(), rd.getDate())) / (1000*60*60*24));
      return diff > 0 ? diff : 0;
    }catch(e){ return '' }
  }

  function daysRemaining(returnDate){
    try{
      const rd = new Date(returnDate);
      const diff = Math.ceil((new Date(rd.getFullYear(), rd.getMonth(), rd.getDate()) - todayStart) / (1000*60*60*24));
      return diff >= 0 ? diff : 0;
    }catch(e){ return '' }
  }

  return (
    <div className="min-h-screen p-6 bg-gray-50">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-2xl shadow-md p-6">
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12}}>
            <div>
              <h1 className="text-2xl font-bold">Due List</h1>
              <div className="text-gray-600">Students with return date before today (overdue)</div>
            </div>
            <div style={{display:'flex', gap:8}}>
              <button onClick={()=>navigate(-1)} className="px-4 py-2 rounded bg-gray-200">Back</button>
              <button onClick={fetchIssued} className="px-4 py-2 rounded bg-blue-600 text-white">Refresh</button>
              <button onClick={async ()=>{
                try{
                  const r = await fetch(`${API_BASE}/api/library/update-edcoins`, { method: 'POST' });
                  if(!r.ok) throw new Error('Sync failed: ' + r.status);
                  const j = await r.json();
                  // refresh list after sync
                  await fetchIssued();
                  alert(`Sync complete — updated ${j.updated || 0} records`);
                }catch(e){
                  console.error('Sync error', e);
                  alert('Failed to sync edcoins');
                }
              }} className="px-4 py-2 rounded bg-green-600 text-white">Sync EduCoins</button>
            </div>
          </div>

          {loading ? (
            <div>Loading issued records…</div>
          ) : error ? (
            <div style={{color:'red'}}>Error: {error}</div>
          ) : (
            <div>
              {/* Overdue Students */}
              <div style={{marginBottom:20}}>
                <h2 style={{fontSize:18, fontWeight:700, marginBottom:8}}>Overdue Students (Return Date Before Today)</h2>
                <div style={{overflowX:'auto', background:'#fff', border:'1px solid #e6e6e6', borderRadius:6}}>
                  <table style={{width:'100%', borderCollapse:'collapse'}}>
                    <thead>
                      <tr style={{textAlign:'left', borderBottom:'1px solid #e5e7eb'}}>
                        <th style={{padding:8}}>Student Name</th>
                        <th style={{padding:8}}>ID</th>
                        <th style={{padding:8}}>Department</th>
                        <th style={{padding:8}}>Book</th>
                        <th style={{padding:8}}>Issued Date</th>
                        <th style={{padding:8}}>Return Date</th>
                        <th style={{padding:8}}>EduCoins</th>
                        <th style={{padding:8}}>Days Overdue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overdue.length === 0 ? (
                        <tr><td colSpan={8} style={{padding:12}}>No overdue records.</td></tr>
                      ) : (
                        overdue.map(it => (
                          <tr key={it._id || `${it.studentId}-${it.bookId}`} style={{borderBottom:'1px solid #f3f4f6'}}>
                            <td style={{padding:8}}>{it.studentName || it.studentId}</td>
                            <td style={{padding:8}}>{it.studentId}</td>
                            <td style={{padding:8}}>{it.department || it.dept || 'General'}</td>
                            <td style={{padding:8}}>{it.bookTitle || it.bookId}</td>
                            <td style={{padding:8}}>{it.issueDate ? new Date(it.issueDate).toLocaleDateString() : ''}</td>
                            <td style={{padding:8}}>{it.returnDate ? new Date(it.returnDate).toLocaleDateString() : ''}</td>
                            <td style={{padding:8}}>{it.edcoins || 0}</td>
                            <td style={{padding:8, color:'#b91c1c', fontWeight:700}}>{daysOverdue(it.returnDate)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Upcoming Returns */}
              <div>
                <h2 style={{fontSize:18, fontWeight:700, marginBottom:8}}>Students with Books Yet to be Returned (Before Due Date)</h2>
                <div style={{overflowX:'auto', background:'#fff', border:'1px solid #e6e6e6', borderRadius:6}}>
                  <table style={{width:'100%', borderCollapse:'collapse'}}>
                    <thead>
                      <tr style={{textAlign:'left', borderBottom:'1px solid #e5e7eb'}}>
                        <th style={{padding:8}}>Student Name</th>
                        <th style={{padding:8}}>ID</th>
                        <th style={{padding:8}}>Department</th>
                        <th style={{padding:8}}>Book</th>
                        <th style={{padding:8}}>Issued Date</th>
                        <th style={{padding:8}}>Return Date</th>
                        <th style={{padding:8}}>EduCoins</th>
                        <th style={{padding:8}}>Days Remaining</th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcoming.length === 0 ? (
                        <tr><td colSpan={8} style={{padding:12}}>No upcoming returns.</td></tr>
                      ) : (
                        upcoming.map(it => (
                          <tr key={it._id || `${it.studentId}-${it.bookId}`} style={{borderBottom:'1px solid #f3f4f6'}}>
                            <td style={{padding:8}}>{it.studentName || it.studentId}</td>
                            <td style={{padding:8}}>{it.studentId}</td>
                            <td style={{padding:8}}>{it.department || it.dept || 'General'}</td>
                            <td style={{padding:8}}>{it.bookTitle || it.bookId}</td>
                            <td style={{padding:8}}>{it.issueDate ? new Date(it.issueDate).toLocaleDateString() : ''}</td>
                            <td style={{padding:8}}>{it.returnDate ? new Date(it.returnDate).toLocaleDateString() : ''}</td>
                            <td style={{padding:8}}>{it.edcoins || 0}</td>
                            <td style={{padding:8, color:'#047857', fontWeight:700}}>{daysRemaining(it.returnDate)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
