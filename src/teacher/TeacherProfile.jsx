import React, { useEffect, useState, useMemo, useCallback } from 'react';
import showToast from '../utils/toast';
import { useParams, Link, useNavigate } from 'react-router-dom';
import './TeacherProfile.css';

const eventImages = import.meta.glob('../assets/*.{png,jpg,jpeg,svg,webp}', { eager: true, import: 'default' });
const defaultEventImage = 'data:image/svg+xml;utf8,' + encodeURIComponent(`\
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="Event placeholder">\
  <defs>\
    <linearGradient id="g" x1="0%" x2="100%" y1="0%" y2="100%">\
      <stop offset="0%" stop-color="#6366f1"/>\
      <stop offset="100%" stop-color="#a855f7"/>\
    </linearGradient>\
  </defs>\
  <rect width="96" height="96" rx="14" fill="url(#g)"/>\
  <text x="50%" y="54%" text-anchor="middle" font-size="18" font-family="Arial, sans-serif" fill="#fff" font-weight="700">Event</text>\
</svg>`);

const getEventImage = (type) => {
  if (!type) return defaultEventImage;
  const slug = String(type).trim().toLowerCase().replace(/\s+/g, '-');
  const exts = ['png', 'jpg', 'jpeg', 'svg', 'webp'];
  for (const ext of exts) {
    const key = `../assets/${slug}.${ext}`;
    if (eventImages[key]) return eventImages[key];
  }
  return defaultEventImage;
};

const TeacherProfile = () => {
  const { id } = useParams();
  // Construct API base URL from environment or fallback
  const API_BASE = useMemo(
    () => import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`),
    []
  );
  const navigate = useNavigate();
  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingSlot, setEditingSlot] = useState(null);
  const [editingSection, setEditingSection] = useState('');
  // Create Event modal state
  const [showEventModal, setShowEventModal] = useState(false);
  // use separate date/time parts (date + hour/minute + AM/PM) instead of datetime-local
  const [eventForm, setEventForm] = useState({ title: '', category: 'Hackathon', venue: '', date: '', hour: '09', minute: '00', ampm: 'AM', eduCoins: 5 });
  const [eventMsg, setEventMsg] = useState({ type: '', text: '' });
  const [eventSubmitting, setEventSubmitting] = useState(false);
  // Teacher events and participant modal
  const [myEvents, setMyEvents] = useState([]);
  const [coinRequests, setCoinRequests] = useState([]);
  const [confirmMsg, setConfirmMsg] = useState({ type: '', text: '' });
  const [eventsLoading, setEventsLoading] = useState(false);
  const [processingRequests, setProcessingRequests] = useState(new Set());
  const prevEventsRef = React.useRef([]);
  const [showParticipantsModal, setShowParticipantsModal] = useState(false);
  const [activeEvent, setActiveEvent] = useState(null);
  const [studentSearch, setStudentSearch] = useState({ dept: '', sem: '', section: '' });
  const [studentResults, setStudentResults] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState(new Set());
  const [participantsMsg, setParticipantsMsg] = useState({ type: '', text: '' });
  const [participantsSubmitting, setParticipantsSubmitting] = useState(false);
  

  useEffect(() => {
    const fetchTeacher = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/admin/teacher`);
        if (!res.ok) throw new Error('Network response was not ok');
        const body = await res.json();
        // support two shapes: legacy array response OR { success:true, teachers: [...] }
        let list = [];
        if (Array.isArray(body)) list = body;
        else if (body && Array.isArray(body.teachers)) list = body.teachers;
        else if (body && body.success && Array.isArray(body.teachers)) list = body.teachers;
        else {
          // unexpected shape
          console.warn('Unexpected /api/admin/teacher response shape', body);
        }
        const found = (list || []).find((t) => String(t.id) === String(id));
        if (found) setTeacher(found);
        else setError('Teacher not found');
      } catch (err) {
        console.error('Error fetching teacher:', err);
        setError('Error fetching teacher data');
      } finally {
        setLoading(false);
      }
    };

    fetchTeacher();
  }, [id]);

  // fetch events created by this teacher
  useEffect(() => {
    let mounted = true;
    const fetchEvents = async () => {
      if (!teacher) return;
      setEventsLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/events?createdBy=${encodeURIComponent(teacher.id)}`);
        if (!res.ok) throw new Error('Failed to load events');
        const js = await res.json();
        if (mounted) {
          const newEvents = js.events || [];
          // detect status changes from previous poll and show a transient notification
          try {
            const prev = prevEventsRef.current || [];
            // map by id for quick lookup
            const prevById = {};
            prev.forEach(e => { if (e && e._id) prevById[String(e._id)] = e; });
            for (const ne of newEvents) {
              const pe = prevById[String(ne._id)];
              if (pe && pe.status !== ne.status) {
                // show a short message for teacher
                if (ne.status === 'approved') {
                  setEventMsg({ type: 'success', text: `Your event "${ne.title}" has been approved by admin.` });
                } else if (ne.status === 'rejected') {
                  setEventMsg({ type: 'error', text: `Your event "${ne.title}" was rejected by admin.` });
                }
                // clear message after a few seconds
                setTimeout(() => setEventMsg({ type: '', text: '' }), 5000);
                // break after first notification to avoid spamming
                break;
              }
            }
          } catch (e) { /* ignore compare errors */ }

          prevEventsRef.current = newEvents;
          setMyEvents(newEvents);
        }
      } catch (err) {
        console.warn('Error loading teacher events', err);
      } finally {
        if (mounted) setEventsLoading(false);
      }
    };

    fetchEvents();

    // poll for updates every 20s
    const iv = setInterval(fetchEvents, 20000);
    return () => { mounted = false; clearInterval(iv); };
  }, [teacher]);

  const handleAttendance = (slot) => {
    // navigate to an attendance page with query params (department & semester now included)
    const q = new URLSearchParams({ day: slot.day, start: slot.start, end: slot.end, subject: slot.subject || '', department: slot.department || '', semester: slot.semester || '', section: slot.section || '' });
    navigate(`/teacher/${id}/attendance?${q.toString()}`);
  };

  const startEditSection = (idx, section) => {
    setEditingSlot(idx);
    setEditingSection(section || '');
  };

  const cancelEditSection = () => {
    setEditingSlot(null);
    setEditingSection('');
  };

  // Participants modal helpers
  const openParticipantsModal = (ev) => {
    setActiveEvent(ev);
    setStudentSearch({ dept: ev.department || teacher?.department || '', sem: '', section: '' });
    setStudentResults([]);
    setSelectedStudents(new Set());
    setParticipantsMsg({ type: '', text: '' });
    setShowParticipantsModal(true);
  };

  const confirmEduCoin = async (eventId, participantId, approve) => {
    // eventId & participantId not used here; we expect requestId instead
    // this function will be replaced by confirmRequest below when using the separate requests collection
    console.warn('Old confirmEduCoin called - this should be replaced by confirmRequest using requestId');
  };

  // Deduplicate requests by unique ID
  const dedupeRequests = useCallback((requests) => {
    const seen = new Set();
    const unique = [];
    for (const req of requests || []) {
      if (!req) continue;
      const id = req._id || req.id;
      if (seen.has(id)) {
        console.log('Skipping duplicate request:', id);
        continue;
      }
      seen.add(id);
      unique.push(req);
      console.log('Request loaded:', id);
    }
    return unique;
  }, []);

  // fetch educoin requests for this teacher
  useEffect(() => {
    if (!teacher) return;
    let mounted = true;
    // try SSE first, fallback to polling
    let es = null;
    let pollId = null;
    const startPolling = () => {
      const fetchRequests = async () => {
        try {
          const res = await fetch(`${API_BASE}/api/educoinRequests?teacherId=${encodeURIComponent(teacher.id)}&status=Pending`);
          const js = await res.json();
          if (!mounted) return;
          if (js && js.success) {
            const deduped = dedupeRequests(js.requests || []);
            setCoinRequests(deduped);
          }
        } catch (e) { console.warn('Failed to load educoin requests', e); }
      };
      fetchRequests();
      pollId = setInterval(fetchRequests, 20000);
    };

    try {
      const path = `/api/educoinRequests/subscribe?teacherId=${encodeURIComponent(teacher.id)}`;
      const candidates = [
        `http://localhost:5000${path}`,
        path
      ];

      let opened = false;

      const tryConnect = (idx) => {
        if (idx >= candidates.length) {
          startPolling();
          return;
        }
        const url = candidates[idx];
        try {
          const conn = new EventSource(url);
          let openedLocal = false;
          const openTimer = setTimeout(() => {
            if (!openedLocal) {
              try { conn.close(); } catch (e) {}
              tryConnect(idx + 1);
            }
          }, 2000);

          conn.onopen = () => { opened = true; openedLocal = true; clearTimeout(openTimer); es = conn; console.log('EduCoin SSE opened', url); };
          conn.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data && data.type === 'educoinRequest' && data.request) {
            // add request to list only if not already present (deduplicate)
            setCoinRequests(prev => {
              const existing = (prev || []).find(r => (r._id || r.id) === (data.request._id || data.request.id));
              if (existing) {
                console.log('SSE: Request already exists, skipping:', data.request._id || data.request.id);
                return prev;
              }
              console.log('SSE: Adding new request:', data.request._id || data.request.id);
              // Always deduplicate the entire list after adding
              const updated = [data.request, ...(prev || [])];
              return dedupeRequests(updated);
            });
            // prominent teacher notification: toast + sound + highlight
            try { showToast(`New EduCoin request from ${data.request.studentName} for ${data.request.eventName}`, 'info'); } catch (e) {}
            try {
              const ctx = new (window.AudioContext || window.webkitAudioContext)();
              const o = ctx.createOscillator();
              const g = ctx.createGain();
              o.type = 'sine'; o.frequency.value = 880; // high pitch
              o.connect(g); g.connect(ctx.destination);
              g.gain.value = 0.0001;
              o.start();
              // ramp up quickly then down
              g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
              g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
              setTimeout(() => { try { o.stop(); ctx.close(); } catch (e) {} }, 300);
            } catch (e) { /* audio not available */ }
          }
        } catch (err) { /* ignore */ }
      };
          conn.onerror = (err) => {
            console.warn('EduCoin SSE error from', url, err);
            try { conn.close(); } catch (e) {}
            tryConnect(idx + 1);
          };
        } catch (err) {
          console.warn('EventSource constructor failed for', candidates[idx], err);
          tryConnect(idx + 1);
        }
      };

      tryConnect(0);
    } catch (err) {
      console.warn('Failed to init SSE for educoin requests', err);
      startPolling();
    }

    return () => { mounted = false; try { if (es) es.close(); } catch(e){} if (pollId) clearInterval(pollId); };
  }, [teacher]);

  importShowToast();

  async function importShowToast(){
    // dynamic import to avoid SSR issues
    try { /* noop placeholder for editor alignment */ } catch(e){}
  }

  const confirmRequest = async (requestId, approve) => {
    // Prevent double-clicks
    if (processingRequests.has(requestId)) {
      console.log('Request already processing:', requestId);
      return;
    }
    
    setProcessingRequests(prev => new Set(prev).add(requestId));
    
    try {
      const path = `${API_BASE}/api/educoinRequests/${encodeURIComponent(requestId)}/${approve ? 'confirm' : 'reject'}`;
      const res = await fetch(path, { method: 'PUT', headers: { 'x-teacher-id': teacher?.id || '' } });
      const js = await res.json();
      if (!res.ok) { 
        alert(js.message || 'Failed'); 
        setProcessingRequests(prev => {
          const next = new Set(prev);
          next.delete(requestId);
          return next;
        });
        return; 
      }
      
      // Immediately remove the request from UI (optimistic update)
      setCoinRequests(prev => (prev || []).filter(r => (r._id || r.id) !== requestId));
      console.log(approve ? 'Confirmed request:' : 'Rejected request:', requestId);
      
      // Refresh events to show updated participant status
      const refreshed = await (await fetch(`${API_BASE}/api/events?createdBy=${encodeURIComponent(teacher.id)}`)).json();
      setMyEvents(refreshed.events || []);
      
      // Do NOT manually refresh requests - let SSE handle it or rely on optimistic update above
      
      // show toast instead of alert
      try {
        const showToast = (await import('../utils/toast')).default;
        showToast(js.message || (approve ? 'EduCoin confirmed and added to student wallet.' : 'Request rejected.'), approve ? 'success' : 'error');
        // also set inline confirmation message for visibility in profile
        setConfirmMsg({ type: approve ? 'success' : 'error', text: js.message || (approve ? 'EduCoin confirmed and added to student wallet.' : 'Request rejected.') });
        setTimeout(() => setConfirmMsg({ type: '', text: '' }), 6000);
      } catch (e) { alert(js.message || (approve ? 'EduCoin confirmed and added to student wallet.' : 'Request rejected.')); }
    } catch (err) { 
      console.error('Confirm request error', err); 
      alert('Server error'); 
    } finally {
      setProcessingRequests(prev => {
        const next = new Set(prev);
        next.delete(requestId);
        return next;
      });
    }
  };

  const closeParticipantsModal = () => {
    setShowParticipantsModal(false);
    setActiveEvent(null);
    setStudentResults([]);
    setSelectedStudents(new Set());
    setParticipantsMsg({ type: '', text: '' });
  };

  const searchStudents = async () => {
    setParticipantsMsg({ type: '', text: '' });
    try {
      const qs = new URLSearchParams(studentSearch).toString();
      const res = await fetch(`${API_BASE}/api/admin/students/search?${qs}`);
      if (!res.ok) throw new Error('Search failed');
      const js = await res.json();
      setStudentResults(js.students || []);
    } catch (err) {
      console.error('Student search error', err);
      setParticipantsMsg({ type: 'error', text: 'Failed to search students' });
    }
  };

  const toggleSelectStudent = (id) => {
    const next = new Set(selectedStudents);
    if (next.has(String(id))) next.delete(String(id)); else next.add(String(id));
    setSelectedStudents(next);
  };

  const submitParticipants = async () => {
    if (!activeEvent) return;
    const arr = Array.from(selectedStudents);
    if (arr.length === 0) { setParticipantsMsg({ type: 'error', text: 'Select at least one student.' }); return; }
    setParticipantsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/events/${activeEvent._id}/participants`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentIds: arr })
      });
      const js = await res.json();
      if (!res.ok) {
        setParticipantsMsg({ type: 'error', text: js.message || 'Failed to add participants' });
      } else {
        setParticipantsMsg({ type: 'success', text: `Added ${js.added?.length || 0} students` });
        // refresh events list
        const refreshed = await (await fetch(`${API_BASE}/api/events?createdBy=${encodeURIComponent(teacher.id)}`)).json();
        setMyEvents(refreshed.events || []);
        // keep modal open for additional adds or close after short delay
        setTimeout(() => { closeParticipantsModal(); }, 1200);
      }
    } catch (err) {
      console.error('Submit participants error', err);
      setParticipantsMsg({ type: 'error', text: 'Server error' });
    } finally {
      setParticipantsSubmitting(false);
    }
  };

  const saveSection = async (idx) => {
    if (!teacher) return;
    const nextTt = (teacher.timetable || []).map((s, i) => i === idx ? { ...s, section: editingSection.trim() } : s);
    const updated = { ...teacher, timetable: nextTt };
    setTeacher(updated);
    setEditingSlot(null);
    setEditingSection('');

    // try to persist to server (upsert teacher)
    try {
      await fetch(`${API_BASE}/api/admin/teacher`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
    } catch (err) {
      console.warn('Failed to persist section change', err);
    }
  };

  // Event modal handlers
  const closeEventModal = () => {
    setShowEventModal(false);
    setEventMsg({ type: '', text: '' });
  };

  const submitEvent = async () => {
    setEventMsg({ type: '', text: '' });
    if (!eventForm.title) {
      setEventMsg({ type: 'error', text: 'Please enter a title.' });
      return;
    }
    if (!eventForm.venue) {
      setEventMsg({ type: 'error', text: 'Please enter a venue.' });
      return;
    }
    if (!eventForm.date) {
      setEventMsg({ type: 'error', text: 'Please choose event date.' });
      return;
    }
    if (!eventForm.hour || !eventForm.minute || !eventForm.ampm) {
      setEventMsg({ type: 'error', text: 'Please choose a valid time.' });
      return;
    }
    setEventSubmitting(true);
    try {
      // construct ISO timestamp from separate parts
      // convert hour to 24-hour
      let hh = parseInt(eventForm.hour, 10);
      const mm = ('' + eventForm.minute).padStart(2, '0');
      if (eventForm.ampm === 'PM' && hh !== 12) hh += 12;
      if (eventForm.ampm === 'AM' && hh === 12) hh = 0;
      const hhStr = String(hh).padStart(2, '0');
      const iso = `${eventForm.date}T${hhStr}:${mm}:00`;
      const payload = {
        title: eventForm.title,
        type: eventForm.category,
        venue: eventForm.venue,
        eventDate: new Date(iso),
        rewardCoins: Number(eventForm.eduCoins) || 0,
        department: teacher?.department || '',
        createdBy: teacher?.id || teacher?.name || ''
      };
      const res = await fetch(`${API_BASE}/api/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      // try to parse JSON safely; sometimes the server returns HTML (404 page) which would throw on res.json()
      let js = null;
      try {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) js = await res.json();
        else js = { text: await res.text() };
      } catch (parseErr) {
        console.warn('Failed to parse response as JSON', parseErr);
        js = { text: 'Invalid server response' };
      }

      if (!res.ok) {
        const msg = js?.message || js?.text || `Server returned ${res.status}`;
        setEventMsg({ type: 'error', text: msg });
        console.error('Submit event error response:', res.status, msg);
      } else {
        setEventMsg({ type: 'success', text: 'Event submitted for admin approval.' });
        // Close after short delay and reset form
        setTimeout(() => {
          setShowEventModal(false);
          setEventMsg({ type: '', text: '' });
          setEventForm({ title: '', category: 'Hackathon', venue: '', date: '', hour: '09', minute: '00', ampm: 'AM', eduCoins: 5 });
        }, 1200);
      }
    } catch (err) {
      console.error('Submit event error', err);
      setEventMsg({ type: 'error', text: 'Server error while submitting.' });
    } finally {
      setEventSubmitting(false);
    }
  };

  if (loading) return <div className="tp-container"><div className="tp-loading">Loading...</div></div>;

  if (error) return (
    <div className="tp-container">
      <div className="tp-error">
        <p>{error}</p>
        <Link to="/teacher/login" className="tp-back">Back to login</Link>
      </div>
    </div>
  );

  return (
    <div className="tp-container">
      <section className="tp-welcome">
        <div className="tp-avatar-wrap">
          {teacher.imageUrl ? (
            <img src={teacher.imageUrl} alt={teacher.name} className="tp-avatar" />
          ) : (
            <div className="tp-avatar tp-avatar--placeholder">{(teacher.name||'').split(' ').map(s=>s[0]).slice(0,2).join('').toUpperCase()}</div>
          )}
        </div>

        <div className="tp-card">
          <h1 className="tp-greeting">Hello {teacher.name}! <span className="tp-sub">Welcome to your dashboard</span></h1>
          <div className="tp-details">
            <div className="tp-row"><span className="tp-label">ID</span><span className="tp-value">{teacher.id}</span></div>
            <div className="tp-row"><span className="tp-label">Subject</span><span className="tp-value">{teacher.subject || '—'}</span></div>
            <div className="tp-row"><span className="tp-label">Designation</span><span className="tp-value">{teacher.designation || '—'}</span></div>
            <div className="tp-row"><span className="tp-label">Department</span><span className="tp-value">{teacher.department || '—'}</span></div>
            {teacher.email && <div className="tp-row"><span className="tp-label">Email</span><span className="tp-value">{teacher.email}</span></div>}
            {teacher.phone && <div className="tp-row"><span className="tp-label">Phone</span><span className="tp-value">{teacher.phone}</span></div>}
          </div>
        </div>
        {/* Create Event button (left-aligned under details) */}
        <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-start', marginTop: 16 }}>
          <button className="tp-create-event-left" onClick={() => { setEventMsg({ type: '', text: '' }); setShowEventModal(true); }}>Create Event</button>
        </div>

        {/* Pending EduCoin confirmations for this teacher */}
        {(() => {
          const pendingRequests = (coinRequests || []).filter(req => 
            req && req.status !== 'approved' && req.status !== 'rejected' && req.status !== 'Approved' && req.status !== 'Rejected'
          );
          return pendingRequests.length > 0 && (
          <div style={{ marginTop: 12, width: '100%' }}>
            <h3 style={{ margin: '6px 0' }}>EduCoin Requests ({pendingRequests.length})</h3>
                {confirmMsg && confirmMsg.text && (
                  <div style={{ margin: '8px 0', padding: 8, borderRadius: 6, background: confirmMsg.type === 'success' ? '#ecfdf5' : '#fff1f2', color: confirmMsg.type === 'success' ? '#065f46' : '#991b1b' }}>{confirmMsg.text}</div>
                )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {pendingRequests.map((r) => {
                const reqId = r._id || r.id;
                const isProcessing = processingRequests.has(reqId);
                return (
                <div key={reqId} style={{ background: '#fff', padding: 8, borderRadius: 8, border: '1px solid #eee', display: 'flex', alignItems: 'center', gap: 8, opacity: isProcessing ? 0.6 : 1 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700 }}>{r.studentName} <span style={{ fontWeight: 600, color: '#6b7280' }}>({r.studentId})</span></div>
                    <div style={{ color: '#6b7280', fontSize: 13 }}>{r.eventName} • {r.createdAt ? new Date(r.createdAt).toLocaleString() : ''}</div>
                    <div style={{ color: '#065f46', fontWeight: 700, marginTop: 4 }}>{(typeof r.educoinAmount === 'number') ? `${r.educoinAmount} EduCoins` : ''}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => confirmRequest(reqId, true)} disabled={isProcessing} style={{ background: isProcessing ? '#9ca3af' : '#10b981', color: '#fff', border: 0, padding: '6px 10px', borderRadius: 6, cursor: isProcessing ? 'not-allowed' : 'pointer' }}>{isProcessing ? '⏳' : '✅'} Confirm</button>
                    <button onClick={() => confirmRequest(reqId, false)} disabled={isProcessing} style={{ background: isProcessing ? '#9ca3af' : '#ef4444', color: '#fff', border: 0, padding: '6px 10px', borderRadius: 6, cursor: isProcessing ? 'not-allowed' : 'pointer' }}>{isProcessing ? '⏳' : '❌'} Reject</button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
          );
        })()}

        {/* Move My Events into the left profile card so it appears below teacher details */}
        <div className="tp-welcome-bottom">
          <section className="tp-events">
            <h2>My Events</h2>
            {eventsLoading ? <p>Loading events...</p> : (
              myEvents && myEvents.length > 0 ? (
                <div className="tp-events-list">
                  {myEvents.map((ev) => {
                    const now = new Date();
                    const start = ev.eventDate ? new Date(ev.eventDate) : null;
                    // Determine registration and event states.
                    // Registration should be allowed only strictly before the event START datetime.
                    // When now >= start => registration closed. The event itself remains active until end time.
                    let registrationClosed = false;
                    let eventClosed = false;
                    if (start) {
                      if (now >= start) registrationClosed = true; // registration closed at start time
                    }

                    // compute event end using durationMinutes when available
                    let end = null;
                    const duration = Number(ev.durationMinutes || 0);
                    if (start && duration > 0) {
                      end = new Date(start.getTime() + Math.round(duration * 60000));
                      if (now > end) eventClosed = true; // event closed after end time
                    }

                    // participant count vs limit (support multiple possible field names)
                    const participantsCount = Array.isArray(ev.participants) ? ev.participants.length : 0;
                    const capacity = (typeof ev.participantLimit === 'number' && ev.participantLimit > 0) ? ev.participantLimit
                      : (typeof ev.maxParticipants === 'number' && ev.maxParticipants > 0) ? ev.maxParticipants
                      : (typeof ev.capacity === 'number' && ev.capacity > 0) ? ev.capacity
                      : null;
                    const capacityReached = capacity !== null && participantsCount >= capacity;
                    if (capacityReached) registrationClosed = true;
                    // Debug logging to help diagnose client-side date parsing/timezone issues.
                    try {
                      // eslint-disable-next-line no-console
                      console.debug('Event date debug', {
                        id: ev._id || ev.id,
                        raw: ev.eventDate,
                        parsedStart: start,
                        now: now,
                        registrationClosed: registrationClosed,
                        capacityReached: capacityReached,
                        eventClosed: eventClosed
                      });
                    } catch (e) { /* ignore */ }
                    const imageSrc = getEventImage(ev.type || ev.category);
                    return (
                      <>
                      <div key={ev._id || ev.id} className="tp-event-card">
                        <div className="tp-event-left">
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <img
                              src={imageSrc}
                              alt={`${ev.type || ev.category || 'Event'} poster`}
                              style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 12, background: '#eef2ff' }}
                              onError={(e) => {
                                if (e.target.dataset.fallback) return;
                                e.target.dataset.fallback = '1';
                                e.target.src = defaultEventImage;
                              }}
                            />
                            <div>
                              <strong>{ev.title}</strong>
                              <div className="tp-ev-meta">{ev.type} • {ev.department || 'All'} • {ev.eventDate ? new Date(ev.eventDate).toLocaleString() : 'TBD'}</div>
                              <div className="tp-ev-status">Status: <span className={`tp-status-${ev.status}`}>{ev.status}</span></div>
                            </div>
                          </div>
                        </div>
                        <div className="tp-event-actions">
                          {ev.status === 'approved' && (
                            <>
                              <button className="tp-small-btn" onClick={() => openParticipantsModal(ev)} disabled={registrationClosed || capacityReached} style={registrationClosed || capacityReached ? { opacity: 0.5, cursor: 'not-allowed' } : {}}>
                                Add Participants
                              </button>
                              {(registrationClosed || capacityReached) && <div style={{ color: '#ef4444', fontSize: 12, marginLeft: 8 }}>Participant Registration Closed</div>}
                            </>
                          )}
                          {ev.status === 'pending' && <span className="tp-note">Awaiting admin approval</span>}
                          {ev.status === 'rejected' && <span className="tp-note">Rejected</span>}
                        </div>
                      </div>
                      <div style={{ marginLeft: 8, display: 'flex', alignItems: 'center' }}>
                        {registrationClosed && !eventClosed && (
                          <div style={{ color: '#ef4444', fontSize: 12, marginLeft: 8 }}>Participant Registration Closed</div>
                        )}
                        {capacityReached && (
                          <div style={{ color: '#ef4444', fontSize: 12, marginLeft: 8 }}>Participant Registration Closed</div>
                        )}
                        {eventClosed && (
                          <div style={{ color: '#ef4444', fontSize: 12, marginLeft: 8 }}>Event Closed</div>
                        )}
                      </div>
                      </>
                    );
                  })}
                </div>
              ) : (
                <p className="tp-empty">You have not created any events.</p>
              )
            )}
          </section>
        </div>
      </section>

      <section className="tp-timetable">
        <h2>Timetable</h2>
        {teacher.timetable && teacher.timetable.length > 0 ? (
          <div className="tp-table-wrap">
            <table className="tp-table">
              <thead>
                <tr>
                  <th>Day</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Subject</th>
                  <th>Section</th>
                  <th>Department</th>
                  <th>Semester</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {teacher.timetable.map((slot, idx) => (
                  <tr key={idx}>
                    <td>{slot.day}</td>
                    <td>{slot.start}</td>
                    <td>{slot.end}</td>
                    <td>{slot.subject || '-'}</td>
                    <td>
                      {editingSlot === idx ? (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input
                            value={editingSection}
                            onChange={(e) => setEditingSection(e.target.value)}
                            placeholder="Section"
                            style={{ padding: '6px 8px', fontSize: '0.9rem' }}
                          />
                          <button onClick={() => saveSection(idx)} className="tp-small-btn">Save</button>
                          <button onClick={cancelEditSection} className="tp-small-btn tp-cancel">Cancel</button>
                        </div>
                      ) : (
                        <span onClick={() => startEditSection(idx, slot.section)} style={{ cursor: 'pointer' }}>
                          {slot.section || '-'}
                        </span>
                      )}
                    </td>
                    <td>{slot.department || '-'}</td>
                    <td>{slot.semester || '-'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button
                          className="tp-attend"
                          onClick={() => handleAttendance(slot)}
                          aria-label={`Take attendance for ${slot.department || '-'} on ${slot.day}`}
                        >
                          Take Attendance
                        </button>
                        <button
                          className="tp-internal-small"
                          onClick={() => {
                            const q = new URLSearchParams({ day: slot.day, start: slot.start, end: slot.end, subject: slot.subject || '', department: slot.department || '', semester: slot.semester || '', section: slot.section || '' });
                            navigate(`/teacher/${id}/internal-marks?${q.toString()}`);
                          }}
                          aria-label={`Open internal marks for ${slot.department || '-'} on ${slot.day}`}
                        >
                          Internal Marks
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="tp-empty">No timetable available.</p>
        )}
      </section>

      <div className="tp-actions">
        <Link to="/teacher/login" className="tp-logout">Logout</Link>
      </div>
      
      {showEventModal && (
        <div className="tp-modal" role="dialog" aria-modal="true">
          <div className="tp-modal-content">
            <h3>Create Event</h3>
            <label>Title</label>
            <input value={eventForm.title} onChange={(e) => setEventForm({...eventForm, title: e.target.value})} placeholder="Event title" />

            <label>Category</label>
            <select value={eventForm.category} onChange={(e) => setEventForm({...eventForm, category: e.target.value})}>
              <option>Hackathon</option>
              <option>Seminar</option>
              <option>Cultural</option>
              <option>Gamathon</option>
              <option>Workshop</option>
            </select>

            <label>Venue / Location</label>
            <input value={eventForm.venue} onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })} placeholder="e.g., Main Auditorium" />

            <label>Timing</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="date" value={eventForm.date} onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} />
              <select value={eventForm.hour} onChange={(e) => setEventForm({ ...eventForm, hour: e.target.value })}>
                {Array.from({ length: 12 }).map((_, i) => {
                  const v = String(i + 1).padStart(2, '0');
                  return <option key={v} value={v}>{v}</option>;
                })}
              </select>
              :
              <select value={eventForm.minute} onChange={(e) => setEventForm({ ...eventForm, minute: e.target.value })}>
                {Array.from({ length: 60 }).map((_, idx) => {
                  const m = String(idx).padStart(2, '0');
                  return <option key={m} value={m}>{m}</option>;
                })}
              </select>
              <select value={eventForm.ampm} onChange={(e) => setEventForm({ ...eventForm, ampm: e.target.value })}>
                <option>AM</option>
                <option>PM</option>
              </select>
            </div>

            <label>EduCoin (reward)</label>
            <input type="number" value={eventForm.eduCoins} onChange={(e) => setEventForm({...eventForm, eduCoins: e.target.value})} />

            {eventMsg.text && <div className={`tp-event-msg ${eventMsg.type === 'error' ? 'error' : 'success'}`}>{eventMsg.text}</div>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="tp-modal-btn tp-cancel" onClick={closeEventModal} disabled={eventSubmitting}>Cancel</button>
              <button className="tp-modal-btn tp-create" onClick={submitEvent} disabled={eventSubmitting}>{eventSubmitting ? 'Submitting...' : 'Submit'}</button>
            </div>
          </div>
        </div>
      )}

      {showParticipantsModal && activeEvent && (
        <div className="tp-modal" role="dialog" aria-modal="true">
          <div className="tp-modal-content">
            <h3>Add Participants — {activeEvent.title}</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input placeholder="Dept" value={studentSearch.dept} onChange={(e)=>setStudentSearch({...studentSearch, dept: e.target.value})} />
              <input placeholder="Sem" value={studentSearch.sem} onChange={(e)=>setStudentSearch({...studentSearch, sem: e.target.value})} />
              <input placeholder="Section (optional)" value={studentSearch.section} onChange={(e)=>setStudentSearch({...studentSearch, section: e.target.value})} />
              <button className="tp-small-btn" onClick={searchStudents}>Search</button>
            </div>

            <div style={{ maxHeight: 260, overflow: 'auto', border: '1px solid #eee', padding: 8, borderRadius: 6 }}>
              {studentResults.length === 0 ? <div style={{ color: '#666' }}>No students. Use search to find students by dept/sem/section.</div> : (
                studentResults.map(s => {
                  const exists = (activeEvent?.participants || []).some(p => String(p.studentId) === String(s._id) || (p.roll && p.roll === s.roll));
                  return (
                    <div key={s._id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 4px', borderBottom: '1px solid #f3f3f3' }}>
                      <input
                        type="checkbox"
                        checked={exists || selectedStudents.has(String(s._id))}
                        onChange={() => { if (!exists) toggleSelectStudent(s._id); }}
                        disabled={exists}
                        title={exists ? 'Already added to this event' : 'Select student'}
                      />
                      <div style={{ flex: 1 }}>
                        <strong>{s.name}</strong> <span style={{ color: '#666', fontSize: 12 }}>({s.roll})</span>
                      </div>
                      <div style={{ color: '#666', fontSize: 12 }}>{s.dept} • Sem {s.sem} {s.section ? `• ${s.section}` : ''}</div>
                      {exists && <div style={{ marginLeft: 8, color: '#065f46', fontWeight: 700, fontSize: 12 }}>✓ Added</div>}
                    </div>
                  );
                })
              )}
            </div>

            {participantsMsg.text && <div className={`tp-event-msg ${participantsMsg.type === 'error' ? 'error' : 'success'}`}>{participantsMsg.text}</div>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="tp-modal-btn tp-cancel" onClick={closeParticipantsModal} disabled={participantsSubmitting}>Cancel</button>
              <button className="tp-modal-btn tp-create" onClick={submitParticipants} disabled={participantsSubmitting}>{participantsSubmitting ? 'Adding...' : 'Add Selected'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherProfile;
