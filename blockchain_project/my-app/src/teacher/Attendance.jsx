import React, { useEffect, useState } from 'react';
import './Attendance.css';
import { useParams, useLocation, useNavigate } from 'react-router-dom';

export default function Attendance() {
  const { id: teacherId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const qs = new URLSearchParams(location.search);
  const slot = {
    day: qs.get('day') || '',
    start: qs.get('start') || '',
    end: qs.get('end') || '',
    subject: qs.get('subject') || '',
    department: qs.get('department') || '',
    semester: qs.get('semester') || '',
    section: qs.get('section') || ''
  };

  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState({});
  const [eventAutoMarked, setEventAutoMarked] = useState({});
  const [eventMap, setEventMap] = useState({}); // studentId -> event
  const [showEvent, setShowEvent] = useState(null); // event to show in modal
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (slot.department) params.set('dept', slot.department);
        // include section only when provided (empty section should match empty)
        if (slot.section !== null) params.set('section', slot.section);
        if (slot.semester) params.set('sem', slot.semester);
        const res = await fetch(`/api/admin/students/search?${params.toString()}`);
        const json = await res.json();
        if (json && json.success) {
          setStudents(json.students || []);
          const sel = {};
          // default to present for all loaded students (matches previous behavior)
          (json.students || []).forEach(s => { sel[s._id] = 'present'; });
          setSelected(sel);

          // After loading students, check for events happening today and mark participants
          try {
            const today = new Date();
            const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const evRes = await fetch(`/api/events?status=approved&limit=1000`);
            if (evRes && evRes.ok) {
              const evJson = await evRes.json();
              if (evJson && Array.isArray(evJson.events)) {
                const marks = {};
                const eventsToday = evJson.events.filter(ev => {
                  if (!ev || !ev.eventDate) return false;
                  const d = new Date(ev.eventDate);
                  return d.getFullYear() === todayOnly.getFullYear() && d.getMonth() === todayOnly.getMonth() && d.getDate() === todayOnly.getDate();
                });
                if (eventsToday.length > 0) {
                  // Build map of participant identifiers to the first matching event
                  const pMap = {};
                  for (const ev of eventsToday) {
                    (ev.participants || []).forEach(p => {
                      const sid = p.studentId ? String(p.studentId) : (p.roll ? String(p.roll) : null);
                      if (!sid) return;
                      // prefer first event found for the student
                      if (!pMap[sid]) pMap[sid] = ev;
                    });
                  }
                  // For each loaded student, if they are in pMap, ensure present and mark icon
                  (json.students || []).forEach(s => {
                    if (pMap[String(s._id)] || pMap[String(s.roll)]) {
                      sel[s._id] = 'present';
                      marks[s._id] = true;
                      // map student to event id/object for click action
                      const ev = pMap[String(s._id)] || pMap[String(s.roll)];
                      if (ev) pMap[String(s._id)] = ev; // ensure key by _id
                    }
                  });
                  // set eventMap from pMap but key by student _id where possible
                  const finalMap = {};
                  (json.students || []).forEach(s => {
                    const ev = pMap[String(s._id)] || pMap[String(s.roll)];
                    if (ev) finalMap[s._id] = ev;
                  });
                  setEventMap(finalMap);
                }
                // update states
                setSelected(sel);
                setEventAutoMarked(marks);
              }
            }
          } catch (e) { console.warn('Failed to fetch events for auto-marking', e && e.message ? e.message : e); }
        } else {
          // fallback: if endpoint doesn't return success, try GET /api/admin/student
          const allRes = await fetch('/api/admin/student');
          const all = await allRes.json();
          const filtered = (Array.isArray(all) ? all : []).filter(s => {
            if (slot.department && String(s.dept || '').trim() !== String(slot.department).trim()) return false;
            if (slot.semester && String(s.sem || '').trim() !== String(slot.semester).trim()) return false;
            if (slot.section && String(s.section || '').trim() !== String(slot.section).trim()) return false;
            return true;
          });
          setStudents(filtered);
          const sel = {}; filtered.forEach(s=> sel[s._id] = 'present'); setSelected(sel);
        }
      } catch (err) {
        console.error('Error loading students for attendance', err);
      } finally { setLoading(false); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (id) => setSelected(prev => ({ ...prev, [id]: !prev[id] }));

  const save = async () => {
    // build attendanceList in requested shape
    const attendanceList = students.map(s => ({
      roll: s.roll,
      name: s.name,
      email: s.email,
      status: (selected[s._id] === 'present') ? 'Present' : 'Absent'
    }));

    // build date as YYYY-MM-DD
    const dateStr = new Date().toISOString().split('T')[0];

    const payload = {
      date: dateStr,
      department: slot.department || '',
      semester: slot.semester || '',
      section: slot.section || '',
      subject: slot.subject || '',
      startTime: slot.start || '',
      endTime: slot.end || '',
      markedBy: teacherId || '',
      attendanceList
    };

    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (json && json.success) {
        alert('Attendance submitted.');
        navigate(-1);
      } else {
        console.error('Attendance save failed', json);
        alert('Failed to save attendance.');
      }
    } catch (err) {
      console.error('Error saving attendance', err);
      alert('Server error while saving attendance');
    }
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Mark Attendance — {slot.subject || slot.department || ''} ({slot.day} {slot.start}–{slot.end})</h2>
      <p>Department: {slot.department || '—'} · Semester: {slot.semester || '—'} · Section: {slot.section || '-'}</p>
      {loading ? <div>Loading students…</div> : (
        <div style={{ marginTop: 12 }}>
          {students.length === 0 ? <div>No students found for this selection.</div> : (
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: 8 }}>Photo</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Roll</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Name</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Email</th>
                  <th style={{ textAlign: 'center', padding: 8 }}>Present</th>
                  <th style={{ textAlign: 'center', padding: 8 }}>Absent</th>
                </tr>
              </thead>
              <tbody>
                {students.map(s => (
                  <tr key={s._id}>
                    <td style={{ padding: 8 }}>
                      {s.imageUrl ? <img src={s.imageUrl} alt={s.name} style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6 }} /> : <div style={{ width: 48, height: 48, background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6 }}>{(s.name||'').split(' ').map(p=>p[0]).slice(0,2).join('').toUpperCase()}</div>}
                    </td>
                    <td style={{ padding: 8 }}>{s.roll}</td>
                    <td style={{ padding: 8 }}>{s.name}</td>
                    <td style={{ padding: 8 }}>{s.email}</td>
                    <td style={{ padding: 8, textAlign: 'center' }}>
                      <label className="radio-label" style={{ justifyContent: 'center' }}>
                        {/* Event participation icon (shown when attendance auto-marked due to event) */}
                        {eventAutoMarked[s._id] && (
                          <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); const ev = eventMap[s._id]; if (ev) setShowEvent(ev); else alert('Event details not available'); }}
                            className={`event-participation-icon-button`}
                            title="Attending event — click to view details"
                            aria-label="Attending event, click to view details"
                            style={{ border: 'none', padding: 0, background: 'transparent', cursor: 'pointer' }}
                          >
                              <span className={`event-participation-icon ${selected[s._id] === 'present' ? 'active' : 'muted'}`} aria-hidden="true">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">
                                  <rect x="3" y="5" width="18" height="16" rx="2" fill="currentColor" />
                                  <path d="M16 3v4M8 3v4" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                                  <path d="M7 11h10M7 15h10" stroke="#ffffffdd" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </span>
                          </button>
                        )}
                        <input
                          type="radio"
                          name={`attendance_${s._id}`}
                          value="present"
                          checked={selected[s._id] === 'present'}
                          onChange={() => setSelected(prev => ({ ...prev, [s._id]: 'present' }))}
                        />
                      </label>
                    </td>
                    <td style={{ padding: 8, textAlign: 'center' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="radio"
                          name={`attendance_${s._id}`}
                          value="absent"
                          checked={selected[s._id] === 'absent'}
                          onChange={() => setSelected(prev => ({ ...prev, [s._id]: 'absent' }))}
                        />
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div style={{ marginTop: 12 }}>
            <button onClick={save} style={{ padding: '8px 12px', marginRight: 8 }}>Save Attendance</button>
            <button onClick={()=>navigate(-1)} style={{ padding: '8px 12px' }}>Cancel</button>
          </div>
        </div>
      )}
      {/* Event details modal */}
      {showEvent ? (
        <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(2,6,23,0.5)' }} onClick={() => setShowEvent(null)}>
          <div style={{ background: '#fff', padding: 20, borderRadius: 8, minWidth: 320, maxWidth: 720 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{String(showEvent.title || 'Event')}</h3>
            <div style={{ color: '#6b7280', marginBottom: 8 }}>{showEvent.department ? `${showEvent.department} • ${showEvent.subject || ''}` : 'Department: N/A'}</div>
            <div style={{ marginBottom: 6 }}><strong>Date:</strong> {showEvent.eventDate ? new Date(showEvent.eventDate).toLocaleString() : '—'}</div>
            <div style={{ marginBottom: 6 }}><strong>Time:</strong> {showEvent.startTime || showEvent.endTime ? `${showEvent.startTime || ''}${showEvent.endTime ? ` - ${showEvent.endTime}` : ''}` : 'Not specified'}</div>
            <div style={{ marginBottom: 6 }}><strong>Venue:</strong> {showEvent.venue || 'Not provided'}</div>
            <div style={{ marginBottom: 6 }}><strong>EduCoins:</strong> {showEvent.rewardCoins || 0}</div>
            <div style={{ marginBottom: 12 }}>{String(showEvent.description || 'No description provided.')}</div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setShowEvent(null)}>Close</button>
              <button className="btn btn-primary" onClick={() => {
                const eventId = showEvent._id || showEvent.id;
                if (!eventId) { alert('Event id missing'); return; }
                setShowEvent(null);
                navigate(`/event/${eventId}`);
              }}>Open Event Page</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
