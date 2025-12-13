import React, { useEffect, useState } from 'react';
import { useSearchParams, useParams, Link } from 'react-router-dom';
import './TeacherProfile.css';
import './InternalMarks.css';

export default function InternalMarks() {
  const { id: teacherId } = useParams();
  const [searchParams] = useSearchParams();
  const department = searchParams.get('department') || searchParams.get('dept') || '';
  const semester = searchParams.get('semester') || searchParams.get('sem') || '';
  const section = searchParams.get('section') || '';
  const subject = searchParams.get('subject') || '';

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  // marksMap will hold { [studentKey]: { first, second, third, total } }
  const [marksMap, setMarksMap] = useState({});
  const [editableMap, setEditableMap] = useState({});
  const [rowMessages, setRowMessages] = useState({});
  const [coinsAddedMap, setCoinsAddedMap] = useState({});
  const [coinsAnimatingMap, setCoinsAnimatingMap] = useState({});
  const originalMarksRef = React.useRef({});

  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

  useEffect(() => {
    async function load() {
      if (!department || !semester) return;
      setLoading(true);
      try {
        // Use existing admin route that searches students by dept/sem/section
        const q = new URLSearchParams({ dept: department, sem: semester });
        if (section) q.set('section', section);
        const res = await fetch(`${API_BASE}/api/admin/students/search?${q.toString()}`);
        if (!res.ok) { setMessage('Failed to load students'); setLoading(false); return; }
        const j = await res.json();
        const list = j.students || [];
        setStudents(list);
        const subjectKey = String(subject || '').replace(/\./g, '_');
        // initialize coinsAddedMap from student docs
        const cMap = {};
        list.forEach(s => {
          const key = s._id || s.roll;
          const existing = s.internalMarks && s.internalMarks[subjectKey];
          cMap[key] = !!(existing && existing.eduCoinCredited);
        });
        setCoinsAddedMap(cMap);
        // initialize marksMap from existing internalMarks if present
        const m = {};
        list.forEach(s => {
          const existing = s.internalMarks && s.internalMarks[subjectKey];
          if (existing && typeof existing === 'object') {
            m[s._id || s.roll] = {
              first: existing.first ?? '',
              second: existing.second ?? '',
              third: existing.third ?? '',
              total: existing.total ?? ''
            };
          } else if (typeof existing === 'number') {
            // legacy numeric value -> populate total only
            m[s._id || s.roll] = { first: '', second: '', third: '', total: existing };
          } else {
            m[s._id || s.roll] = { first: '', second: '', third: '', total: '' };
          }
        });
  setMarksMap(m);
  // keep original snapshot for cancel
  originalMarksRef.current = m;
  setEditableMap({});
      } catch (err) {
        console.error(err);
        setMessage('Network error');
      } finally { setLoading(false); }
    }
    load();
  }, [department, semester, section, subject]);

  const handleChange = (studentKey, field, val) => {
    // ensure numeric or empty
    const num = val === '' ? '' : Number(val);
    setMarksMap(prev => {
      const cur = prev[studentKey] || { first: '', second: '', third: '', total: '' };
      const next = { ...cur, [field]: num };
      // if first, second and third are numbers, compute average total automatically
      const f = Number(next.first);
      const s = Number(next.second);
      const t = Number(next.third);
      if (Number.isFinite(f) && Number.isFinite(s) && Number.isFinite(t)) {
        // average of three, rounded to 2 decimals or integer
        const avg = Math.round(((f + s + t) / 3) * 100) / 100;
        next.total = avg;
      } else {
        next.total = next.total || '';
      }
      return { ...prev, [studentKey]: next };
    });
  };

  const computeEduCoins = (total) => {
    if (total === null || total === '' || typeof total === 'undefined') return 0;
    const t = Number(total);
    if (t === 50) return 10;
    if (t >= 40 && t < 50) return 8;
    if (t >= 30 && t < 40) return 4;
    if (t >= 20 && t < 30) return 2;
    return 0;
  };

  const handleAddEduCoins = async (studentKey) => {
    const s = students.find(st => (st._id || st.roll) === studentKey);
    if (!s) { setRowMessages(prev => ({ ...prev, [studentKey]: 'Student not found' })); return; }
    const m = marksMap[studentKey] || {};
    const total = m.total;
    const amount = computeEduCoins(total);
    if (!amount) { setRowMessages(prev => ({ ...prev, [studentKey]: 'No coins to add for this total' })); return; }
    setRowMessages(prev => ({ ...prev, [studentKey]: 'Adding EduCoins...' }));
    try {
      const res = await fetch(`${API_BASE}/api/students/credit-internal-coins`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: s._id || s.roll, subject: subject || 'Internal', amount }) });
      if (!res.ok) { setRowMessages(prev => ({ ...prev, [studentKey]: 'Failed to credit coins' })); return; }
      const j = await res.json();
      if (j && j.success && j.student) {
        // update local student in list
        setStudents(prev => prev.map(p => ((p._id || p.roll) === (s._id || s.roll) ? j.student : p)));
        // trigger animation then mark added
        setCoinsAnimatingMap(prev => ({ ...prev, [studentKey]: true }));
        setCoinsAddedMap(prev => ({ ...prev, [studentKey]: true }));
        // clear animating flag after animation
        setTimeout(() => setCoinsAnimatingMap(prev => ({ ...prev, [studentKey]: false })), 1200);
        // update localStorage student if matching
        try {
          const stored = JSON.parse(localStorage.getItem('student') || 'null');
          if (stored && (stored._id || stored.roll) === (j.student._id || j.student.roll)) {
            localStorage.setItem('student', JSON.stringify(j.student));
          }
        } catch (e) { /* ignore */ }
        // dispatch a global event so other components (e.g., Student dashboard) update immediately in this SPA
        try {
          window.dispatchEvent(new CustomEvent('studentUpdated', { detail: { student: j.student } }));
        } catch (e) { /* ignore */ }
        setRowMessages(prev => ({ ...prev, [studentKey]: `EduCoins added (${amount})` }));
        setTimeout(()=> setRowMessages(prev => ({ ...prev, [studentKey]: '' })), 3000);
      } else {
        setRowMessages(prev => ({ ...prev, [studentKey]: 'Credit failed' }));
      }
    } catch (err) {
      console.error(err);
      setRowMessages(prev => ({ ...prev, [studentKey]: 'Network error' }));
    }
  };

  const handleEdit = (studentKey) => {
    setEditableMap(prev => ({ ...prev, [studentKey]: true }));
  };

  const handleCancel = (studentKey) => {
    const orig = originalMarksRef.current[studentKey] || { first: '', second: '', third: '', total: '' };
    setMarksMap(prev => ({ ...prev, [studentKey]: { ...orig } }));
    setEditableMap(prev => ({ ...prev, [studentKey]: false }));
  };

  const rowHasChanges = (studentKey) => {
    const orig = originalMarksRef.current[studentKey] || { first: '', second: '', third: '', total: '' };
    const cur = marksMap[studentKey] || { first: '', second: '', third: '', total: '' };
    const norm = (v) => (v === null || typeof v === 'undefined') ? '' : String(v);
    return norm(orig.first) !== norm(cur.first) || norm(orig.second) !== norm(cur.second) || norm(orig.third) !== norm(cur.third) || norm(orig.total) !== norm(cur.total);
  };

  const handleRowSave = async (studentKey) => {
    // save single student's marks
    const s = students.find(st => (st._id || st.roll) === studentKey);
    if (!s) { setMessage('Student not found'); return; }
    const m = marksMap[studentKey];
    if (!m) { setMessage('No marks to save'); return; }
    const payload = [{ studentId: s._id || s.roll, subject: subject || 'Internal', marks: { first: m.first === '' ? null : Number(m.first), second: m.second === '' ? null : Number(m.second), third: m.third === '' ? null : Number(m.third), total: m.total === '' ? null : Number(m.total) } }];
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/students/internal-marks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ marks: payload }) });
      if (!res.ok) { setRowMessages(prev => ({ ...prev, [studentKey]: 'Save failed' })); setLoading(false); return; }
      const j = await res.json();
      // update original snapshot
      originalMarksRef.current[studentKey] = { ...m };
      setEditableMap(prev => ({ ...prev, [studentKey]: false }));

      // fetch latest student doc to get updated fields like coins, imageUrl etc.
      try {
        const ident = s._id || s.roll;
        const r2 = await fetch(`${API_BASE}/api/admin/student/${encodeURIComponent(ident)}`);
        if (r2.ok) {
          const jd = await r2.json();
          if (jd && jd.success && jd.student) {
            // replace student in list
            setStudents(prev => prev.map(p => ((p._id || p.roll) === (s._id || s.roll) ? jd.student : p)));
          }
        }
      } catch (e) {
        // ignore fetch failures
      }

      setRowMessages(prev => ({ ...prev, [studentKey]: `Marks saved successfully for ${s.name}` }));
      setTimeout(()=> setRowMessages(prev => ({ ...prev, [studentKey]: '' })), 3000);
    } catch (err) {
      console.error(err);
      setRowMessages(prev => ({ ...prev, [studentKey]: 'Network error' }));
    } finally { setLoading(false); }
  };

  const handleSave = async () => {
    const payload = [];
    for (const s of students) {
      const key = s._id || s.roll;
      const m = marksMap[key];
      if (!m) continue;
      // only include if at least one mark entered
      const anyEntered = (m.first !== '' && m.first !== null) || (m.second !== '' && m.second !== null) || (m.third !== '' && m.third !== null);
      if (!anyEntered) continue;
      payload.push({ studentId: s._id || s.roll, subject: subject || 'Internal', marks: { first: m.first === '' ? null : Number(m.first), second: m.second === '' ? null : Number(m.second), third: m.third === '' ? null : Number(m.third), total: m.total === '' ? null : Number(m.total) } });
    }
    if (payload.length === 0) { setMessage('No marks to save'); return; }
    setLoading(true);
    try {
  const res = await fetch(`${API_BASE}/api/students/internal-marks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ marks: payload }) });
      if (!res.ok) { setMessage('Save failed'); setLoading(false); return; }
      const j = await res.json();
      setMessage('Marks saved');
      setTimeout(()=>setMessage(''), 2000);
    } catch (err) {
      console.error(err);
      setMessage('Network error');
    } finally { setLoading(false); }
  };

  return (
    <div className="tp-container">
      <div className="im-card">
        <div className="im-topline">
          <h2 className="im-header">Internal Marks - {subject || 'Subject'}</h2>
          <div>
            <Link to={`/teacher/${teacherId}`} className="im-back">Back</Link>
          </div>
        </div>

        <div className="im-meta">
          <strong>Department:</strong> {department} &nbsp; <strong>Semester:</strong> {semester} &nbsp; <strong>Section:</strong> {section || '—'}
        </div>

        {loading ? <div>Loading...</div> : (
          <div>
            <table className="im-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: 8 }}>Photo</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Roll</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Name</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>First Internal (out of 50)</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Second Internal (out of 50)</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Third Internal (out of 50)</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Total (avg)</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map(s => {
                  const key = s._id || s.roll;
                  const m = marksMap[key] || { first: '', second: '', third: '', total: '' };
                  const amountForRow = computeEduCoins(m.total);
                  // Only lock edits when EduCoins were already credited for this student+subject.
                  // Do NOT lock when computed amount is 0 so teachers can enter marks first.
                  const eduDisabled = !!coinsAddedMap[key];
                  const editable = !eduDisabled && !!editableMap[key];
                  return (
                    <tr key={key} style={{ borderTop: '1px solid #eee' }}>
                      <td style={{ padding: 8, width: 120 }}>
                        {s.imageUrl ? <img src={s.imageUrl} alt={s.name} className="im-photo" /> : <div style={{ width:60, height:60, background:'#ddd', borderRadius:60, display:'flex', alignItems:'center', justifyContent:'center' }}>{(s.name||'').split(' ').map(t=>t[0]).slice(0,2).join('').toUpperCase()}</div>}
                      </td>
                      <td style={{ padding: 8 }}>{s.roll}</td>
                      <td style={{ padding: 8 }}>{s.name}</td>
                      <td style={{ padding: 8 }}>
                        <input disabled={!editable} type="number" min="0" max="50" value={m.first ?? ''} onChange={(e)=>{
                          const v = e.target.value === '' ? '' : Math.min(50, Math.max(0, Number(e.target.value)));
                          handleChange(key, 'first', v);
                        }} />
                      </td>
                      <td style={{ padding: 8 }}>
                        <input disabled={!editable} type="number" min="0" max="50" value={m.second ?? ''} onChange={(e)=>{
                          const v = e.target.value === '' ? '' : Math.min(50, Math.max(0, Number(e.target.value)));
                          handleChange(key, 'second', v);
                        }} />
                      </td>
                      <td style={{ padding: 8 }}>
                        <input disabled={!editable} type="number" min="0" max="50" value={m.third ?? ''} onChange={(e)=>{
                          const v = e.target.value === '' ? '' : Math.min(50, Math.max(0, Number(e.target.value)));
                          handleChange(key, 'third', v);
                        }} />
                      </td>
                      <td style={{ padding: 8 }}>{(m.total === '' || m.total === null) ? '—' : m.total}</td>
                      <td style={{ padding: 8 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          {!eduDisabled ? (
                            <>
                              <button onClick={()=>handleEdit(key)} className="im-edit-button">Edit</button>
                              <button
                                onClick={()=>handleRowSave(key)}
                                disabled={loading || !editable || !rowHasChanges(key)}
                                className="im-row-save"
                              >
                                {(originalMarksRef.current[key] && (originalMarksRef.current[key].first !== '' || originalMarksRef.current[key].second !== '' || originalMarksRef.current[key].third !== '' || originalMarksRef.current[key].total !== '')) ? 'Update' : 'Save'}
                              </button>
                              {editable ? <button onClick={()=>handleCancel(key)} disabled={loading} className="im-cancel-button">Cancel</button> : null}
                            </>
                          ) : (
                            // when EduCoin button is disabled, hide edit/update controls
                            <span style={{ color: '#64748b', fontSize: 13 }}>Locked</span>
                          )}
                        </div>
                        {rowMessages[key] ? <div style={{ marginTop: 6, color:'#065f46', fontSize: 13 }}>{rowMessages[key]}</div> : null}
                        {/* Add EduCoin button */}
                        <div style={{ marginTop: 8 }}>
                          {coinsAddedMap[key] ? (
                            <span className="coin-check-wrap">
                              {coinsAnimatingMap[key] ? (
                                <span className="coin-check coin-check-pulse">✓</span>
                              ) : (
                                <span className="coin-check">✓</span>
                              )}
                              <button disabled className="im-cancel-button">EduCoin Added</button>
                            </span>
                          ) : (() => {
                            const amount = computeEduCoins(m.total);
                            const disabled = amount === 0;
                            return (
                              <button onClick={()=>handleAddEduCoins(key)} disabled={disabled} className="im-edit-button">
                                {disabled ? 'No EduCoins' : `Add ${amount} EduCoins`}
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Per-row save/update is used. Top-level bulk save removed to avoid accidental saves. */}
            <div style={{ marginTop: 12 }}>
              {message && <span className="im-message">{message}</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
