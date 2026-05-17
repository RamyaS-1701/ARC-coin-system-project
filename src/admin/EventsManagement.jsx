import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getApiBaseUrl } from '../utils/apiBase';

export default function EventsManagement(){
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [approveData, setApproveData] = useState({ date: '', hour: '09', minute: '00', ampm: 'AM', rewardCoins: 0, minAttendanceMinutes: 0, durationMinutes: 0, approvedBy: 'Admin' });
  const navigate = useNavigate();

  const fetchEvents = async () => {
    setLoading(true);
    try{
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/api/events?status=pending`);
      const js = await res.json();
      if(res.ok) setEvents(js.events || []);
      else setError(js.message || 'Failed to load');
    }catch(e){ setError('Failed to load'); console.error(e); }
    setLoading(false);
  };

  useEffect(()=>{ fetchEvents(); }, []);

  const openApprove = (ev) => {
    setSelected(ev);
    if (ev && ev.eventDate) {
      const d = new Date(ev.eventDate);
      // local date in yyyy-mm-dd
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const date = `${yyyy}-${mm}-${dd}`;
      let hh = d.getHours();
      const minute = String(d.getMinutes()).padStart(2, '0');
      const ampm = hh >= 12 ? 'PM' : 'AM';
      hh = hh % 12; if (hh === 0) hh = 12;
      const hour = String(hh).padStart(2, '0');
      setApproveData({ date, hour, minute, ampm, rewardCoins: ev.rewardCoins || 0, minAttendanceMinutes: ev.minAttendanceMinutes || 0, durationMinutes: ev.durationMinutes || 0, approvedBy: 'Admin' });
    } else {
      setApproveData({ date: '', hour: '09', minute: '00', ampm: 'AM', rewardCoins: ev.rewardCoins || 0, minAttendanceMinutes: ev.minAttendanceMinutes || 0, durationMinutes: ev.durationMinutes || 0, approvedBy: 'Admin' });
    }
    setModalOpen(true);
  };

  const doApprove = async () => {
    if(!selected) return;
    try{
      // construct ISO timestamp from separate parts
      let eventDate = null;
      if (approveData.date) {
        let hh = parseInt(approveData.hour || '0', 10);
        const mm = String(approveData.minute || '00').padStart(2, '0');
        if ((approveData.ampm || 'AM') === 'PM' && hh !== 12) hh += 12;
        if ((approveData.ampm || 'AM') === 'AM' && hh === 12) hh = 0;
        const hhStr = String(hh).padStart(2, '0');
        const iso = `${approveData.date}T${hhStr}:${mm}:00`;
        eventDate = iso;
      }
      const body = { eventDate, rewardCoins: Number(approveData.rewardCoins)||0, minAttendanceMinutes: Number(approveData.minAttendanceMinutes)||0, durationMinutes: Number(approveData.durationMinutes)||0, approvedBy: approveData.approvedBy };
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/api/events/${selected._id}/approve`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const js = await res.json();
      if(!res.ok) { alert(js.message || 'Failed'); return; }
      // success
      setModalOpen(false); setSelected(null); fetchEvents();
      alert('Event approved and added to events collection.');
    }catch(e){ console.error(e); alert('Server error'); }
  };

  const doReject = async (ev) => {
    if(!confirm('Reject this event request?')) return;
    try{
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/api/events/${ev._id}/reject`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'Rejected by admin' }) });
      const js = await res.json();
      if(!res.ok){ alert(js.message||'Failed'); return; }
      fetchEvents();
      alert('Event request rejected.');
    }catch(e){ console.error(e); alert('Server error'); }
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Event Management (Pending Requests)</h2>
      {loading && <div>Loading...</div>}
      {error && <div style={{ color: 'red' }}>{error}</div>}
      {!loading && events.length === 0 && <div>No pending requests.</div>}
      <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
        {events.map(ev => (
          <div key={ev._id} style={{ border: '1px solid #e5e7eb', padding: 12, borderRadius: 8, background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <strong>{ev.title}</strong>
                <div style={{ color:'#6b7280' }}>{ev.type} • Dept: {ev.department} • By: {ev.createdBy}</div>
              </div>
              {/* computed preview of selected date/time */}
              <div style={{ color: '#374151', fontSize: 13, marginTop: 6 }}>
                {(() => {
                  if (!approveData || !approveData.date) return <em style={{ color: '#6b7280' }}>No date selected</em>;
                  try {
                    let hh = parseInt(approveData.hour || '0', 10);
                    const mm = String(approveData.minute || '00').padStart(2, '0');
                    if ((approveData.ampm || 'AM') === 'PM' && hh !== 12) hh += 12;
                    if ((approveData.ampm || 'AM') === 'AM' && hh === 12) hh = 0;
                    const hhStr = String(hh).padStart(2, '0');
                    const iso = `${approveData.date}T${hhStr}:${mm}:00`;
                    const d = new Date(iso);
                    if (isNaN(d.getTime())) return <em style={{ color: '#6b7280' }}>Invalid date/time</em>;
                    return <div>Preview: <strong>{d.toLocaleString()}</strong></div>;
                  } catch (e) { return <em style={{ color: '#6b7280' }}>Invalid date/time</em>; }
                })()}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => openApprove(ev)} style={{ background:'#10b981', color:'#fff', border:0, padding:'6px 10px', borderRadius:6 }}>Accept</button>
                <button onClick={() => doReject(ev)} style={{ background:'#ef4444', color:'#fff', border:0, padding:'6px 10px', borderRadius:6 }}>Reject</button>
              </div>
            </div>
            <div style={{ marginTop:8 }}>{ev.description}</div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.35)', display:'flex', alignItems:'center', justifyContent:'center' }}>
          <div style={{ background:'#fff', padding:20, borderRadius:8, width:480 }}>
            <h3>Approve Event</h3>
            <div style={{ display:'grid', gap:8 }}>
              <label>Event Date & Time</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="date" value={approveData.date} onChange={(e)=>setApproveData({...approveData, date: e.target.value})} />
                <select value={approveData.hour} onChange={(e)=>setApproveData({...approveData, hour: e.target.value})}>
                  {Array.from({ length: 12 }).map((_, i) => {
                    const v = String(i + 1).padStart(2, '0');
                    return <option key={v} value={v}>{v}</option>;
                  })}
                </select>
                :
                <select value={approveData.minute} onChange={(e)=>setApproveData({...approveData, minute: e.target.value})}>
                  {Array.from({ length: 60 }).map((_, idx) => {
                    const m = String(idx).padStart(2, '0');
                    return <option key={m} value={m}>{m}</option>;
                  })}
                </select>
                <select value={approveData.ampm} onChange={(e)=>setApproveData({...approveData, ampm: e.target.value})}>
                  <option>AM</option>
                  <option>PM</option>
                </select>
              </div>
              <label>Reward EduCoins</label>
              <input type="number" value={approveData.rewardCoins} onChange={(e)=>setApproveData({...approveData, rewardCoins: e.target.value})} />
              <label>Min Attendance (minutes)</label>
              <input type="number" value={approveData.minAttendanceMinutes} onChange={(e)=>setApproveData({...approveData, minAttendanceMinutes: e.target.value})} />
              <label>Duration (minutes)</label>
              <input type="number" value={approveData.durationMinutes} onChange={(e)=>setApproveData({...approveData, durationMinutes: e.target.value})} />
            </div>
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:12 }}>
              <button onClick={()=>{ setModalOpen(false); setSelected(null);} }>Cancel</button>
              <button onClick={doApprove} style={{ background:'#2563eb', color:'#fff', border:0, padding:'8px 12px', borderRadius:6 }}>Approve & Add</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
