import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './DueList.css';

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
    <div className="duelist-page">
      <div className="duelist-container">
        <div className="duelist-header">
          <h1 className="duelist-title">📚 Due List</h1>
          <div className="duelist-actions">
            <button onClick={() => navigate(-1)} className="btn-action btn-secondary">← Back</button>
            <button onClick={fetchIssued} className="btn-action">🔄 Refresh</button>
            <button onClick={async () => {
              try {
                const r = await fetch(`${API_BASE}/api/library/update-edcoins`, { method: 'POST' });
                if (!r.ok) throw new Error('Sync failed: ' + r.status);
                const j = await r.json();
                await fetchIssued();
                alert(`✅ Sync complete — updated ${j.updated || 0} records`);
              } catch (e) {
                console.error('Sync error', e);
                alert('❌ Failed to sync edcoins');
              }
            }} className="btn-action">💰 Sync EduCoins</button>
          </div>
        </div>

        {loading ? (
          <div className="loading">
            <div className="loading-spinner"></div>
            <p className="loading-text">Loading issued records…</p>
          </div>
        ) : error ? (
          <div className="error-message">⚠️ Error: {error}</div>
        ) : (
          <div>
            {/* Overdue Students Section */}
            <div className="duelist-section">
              <div className="section-header">
                <span className="section-icon">⏰</span>
                <div>
                  <h2 className="section-title">Overdue Students</h2>
                  <p className="section-subtitle">Return date before today</p>
                </div>
              </div>
              <div className="duelist-table-wrapper">
                <table className="duelist-table">
                  <thead>
                    <tr>
                      <th>Student Name</th>
                      <th>ID</th>
                      <th>Department</th>
                      <th>Book</th>
                      <th>Issued Date</th>
                      <th>Return Date</th>
                      <th>EduCoins</th>
                      <th>Days Overdue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overdue.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="empty-state" style={{ padding: '24px' }}>
                          <div className="empty-icon">✅</div>
                          <p className="empty-text">No overdue records.</p>
                        </td>
                      </tr>
                    ) : (
                      overdue.map(it => (
                        <tr key={it._id || `${it.studentId}-${it.bookId}`}>
                          <td><strong>{it.studentName || it.studentId}</strong></td>
                          <td>{it.studentId}</td>
                          <td>{it.department || it.dept || 'General'}</td>
                          <td>{it.bookTitle || it.bookId}</td>
                          <td>{it.issueDate ? new Date(it.issueDate).toLocaleDateString() : '—'}</td>
                          <td>{it.returnDate ? new Date(it.returnDate).toLocaleDateString() : '—'}</td>
                          <td><span className="badge badge-overdue">{it.edcoins || 0}</span></td>
                          <td><span className="days-counter">{daysOverdue(it.returnDate)} days</span></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Upcoming Returns Section */}
            <div className="duelist-section">
              <div className="section-header">
                <span className="section-icon">📋</span>
                <div>
                  <h2 className="section-title">Upcoming Returns</h2>
                  <p className="section-subtitle">Books yet to be returned before due date</p>
                </div>
              </div>
              <div className="duelist-table-wrapper">
                <table className="duelist-table">
                  <thead>
                    <tr>
                      <th>Student Name</th>
                      <th>ID</th>
                      <th>Department</th>
                      <th>Book</th>
                      <th>Issued Date</th>
                      <th>Return Date</th>
                      <th>EduCoins</th>
                      <th>Days Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcoming.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="empty-state" style={{ padding: '24px' }}>
                          <div className="empty-icon">📚</div>
                          <p className="empty-text">No upcoming returns.</p>
                        </td>
                      </tr>
                    ) : (
                      upcoming.map(it => (
                        <tr key={it._id || `${it.studentId}-${it.bookId}`}>
                          <td><strong>{it.studentName || it.studentId}</strong></td>
                          <td>{it.studentId}</td>
                          <td>{it.department || it.dept || 'General'}</td>
                          <td>{it.bookTitle || it.bookId}</td>
                          <td>{it.issueDate ? new Date(it.issueDate).toLocaleDateString() : '—'}</td>
                          <td>{it.returnDate ? new Date(it.returnDate).toLocaleDateString() : '—'}</td>
                          <td><span className="badge badge-pending">{it.edcoins || 0}</span></td>
                          <td><span className="days-remaining">{daysRemaining(it.returnDate)} days</span></td>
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
  );
}
