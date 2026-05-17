import React, { useEffect, useState, useCallback } from 'react';
import showToast from '../utils/toast';

const HomePage = () => {
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attendanceSummary, setAttendanceSummary] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSubject, setModalSubject] = useState('');
  const [modalSessions, setModalSessions] = useState([]);
  const [walletOpen, setWalletOpen] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);
  const [myEvents, setMyEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [participantEntry, setParticipantEntry] = useState(null);
  const [checkInEnabled, setCheckInEnabled] = useState(false);
  const [checkOutEnabled, setCheckOutEnabled] = useState(false);
  const [checkInMessage, setCheckInMessage] = useState('');
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  // Attendance rewards section
  const [attendanceRewards, setAttendanceRewards] = useState([]);
  const [rewardsLoading, setRewardsLoading] = useState(false);
  const [rewardsStats, setRewardsStats] = useState(null);
  
  // Multi-ledger system
  const [activeLedger, setActiveLedger] = useState('attendance'); // 'attendance' | 'canteen' | 'library' | 'stationary' | 'parent'
  const [canteenLedger, setCanteenLedger] = useState([]);
  const [canteenLoading, setCanteenLoading] = useState(false);
  const [libraryLedger, setLibraryLedger] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [stationaryLedger, setStationaryLedger] = useState([]);
  const [stationaryLoading, setStationaryLoading] = useState(false);
  const [parentLedger, setParentLedger] = useState([]);
  const [parentLoading, setParentLoading] = useState(false);
  const [parentNotificationCount, setParentNotificationCount] = useState(0);

  const normalizeSemester = (value) => String(value ?? '').trim();
  const toNumber = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  useEffect(() => {
    // Try to load student from localStorage first
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem('student')); } catch (e) { stored = null; }
    if (!stored) {
      setLoading(false);
      return;
    }

    // Fetch fresh student data from backend by _id (if available) or roll
    const identifier = stored._id || stored.roll;
    if (!identifier) {
      setStudent(stored);
      setLoading(false);
      return;
    }

    // Try backend directly first (dev server), then fallback to relative path
    (async () => {
      try {
        let r;
        try {
          r = await fetch(`http://localhost:5000/api/admin/student/${encodeURIComponent(identifier)}`);
        } catch (e) {
          r = await fetch(`/api/admin/student/${encodeURIComponent(identifier)}`);
        }

        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          const txt = await r.text();
          console.error('Unexpected student detail response (not JSON):', txt.slice(0, 500));
          setStudent(stored);
          setError('Unexpected response fetching student details (not JSON)');
          return;
        }

        const data = await r.json();
        if (data && data.success && data.student) {
          setStudent(data.student);
        } else {
          setStudent(stored);
          if (data && data.message) setError(data.message);
        }
      } catch (err) {
        console.error('Error fetching student details:', err);
        setStudent(stored);
        setError('Failed to load latest details');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // fetch attendance summary for this student (per-subject percentages)
  const fetchSummary = useCallback(async (studentIdentifier) => {
    if (!studentIdentifier) return;
    try {
      const roll = studentIdentifier.roll || studentIdentifier;
      let r;
      try { r = await fetch(`http://localhost:5000/api/admin/attendance/summary?roll=${encodeURIComponent(roll)}`); }
      catch (e) { r = await fetch(`/api/admin/attendance/summary?roll=${encodeURIComponent(roll)}`); }
      const json = await r.json();
      if (json && json.success) setAttendanceSummary(json.summary || []);
    } catch (err) {
      console.error('Failed to load attendance summary', err);
    }
  }, []);

  // when student is loaded, fetch summary and poll every 15s
  useEffect(() => {
    if (!student) return;
    fetchSummary(student);
    const id = setInterval(() => fetchSummary(student), 15000);
    return () => clearInterval(id);
  }, [student, fetchSummary]);

  // fetch events assigned to this student (participants array contains student)
  useEffect(() => {
    if (!student) return;
    let mounted = true;
    const fetchStudentEvents = async () => {
      setEventsLoading(true);
      try {
        // fetch approved events and filter client-side by participant match
        let r;
        try { r = await fetch(`http://localhost:5000/api/events?status=approved`); }
        catch (e) { r = await fetch(`/api/events?status=approved`); }
        const json = await r.json();
        if (!mounted) return;
        if (json && json.success && Array.isArray(json.events)) {
          const sid = String(student._id || '');
          const sroll = String(student.roll || '').trim();
          const matched = json.events.filter(ev => {
            if (!ev || !Array.isArray(ev.participants)) return false;
            return ev.participants.some(p => {
              try {
                if (p && p.studentId && String(p.studentId) === sid) return true;
                if (p && p.roll && String(p.roll).trim() === sroll && sroll) return true;
              } catch (e) { /* ignore */ }
              return false;
            });
          });
          setMyEvents(prev => {
            const prevIds = (prev || []).map(x => String(x._id)).join(',');
            const newIds = (matched || []).map(x => String(x._id)).join(',');
            if (prevIds === newIds) return prev;
            return matched;
          });
        } else {
          setMyEvents([]);
        }
      } catch (err) {
        console.error('Failed to load student events', err);
        setMyEvents([]);
      } finally {
        if (mounted) setEventsLoading(false);
      }
    };
    fetchStudentEvents();
    const tid = setInterval(fetchStudentEvents, 20000); // poll every 20s
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  // Fetch attendance reward history (EduCoins earned from attendance)
  useEffect(() => {
    if (!student || !student.roll) return;
    let mounted = true;
    const fetchAttendanceRewards = async () => {
      setRewardsLoading(true);
      try {
        let r;
        try { r = await fetch(`http://localhost:5000/api/admin/attendance/rewards?roll=${encodeURIComponent(student.roll)}&limit=100`); }
        catch (e) { r = await fetch(`/api/admin/attendance/rewards?roll=${encodeURIComponent(student.roll)}&limit=100`); }
        const json = await r.json();
        if (!mounted) return;
        if (json && json.success) {
          setAttendanceRewards(json.rewards || []);
          setRewardsStats(json.stats || {});
        } else {
          setAttendanceRewards([]);
          setRewardsStats(null);
        }
      } catch (err) {
        console.error('Failed to load attendance rewards', err);
        setAttendanceRewards([]);
        setRewardsStats(null);
      } finally {
        if (mounted) setRewardsLoading(false);
      }
    };
    fetchAttendanceRewards();
    const tid = setInterval(fetchAttendanceRewards, 30000); // poll every 30s
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  // Fetch canteen ledger (blockchain transactions where createdBy='canteen')
  useEffect(() => {
    if (!student || !student.roll) return;
    let mounted = true;
    const fetchCanteenLedger = async () => {
      setCanteenLoading(true);
      try {
        let r;
        try { r = await fetch(`http://localhost:5000/api/admin/transactions?studentRoll=${encodeURIComponent(student.roll)}&createdBy=canteen&limit=100`); }
        catch (e) { r = await fetch(`/api/admin/transactions?studentRoll=${encodeURIComponent(student.roll)}&createdBy=canteen&limit=100`); }
        const json = await r.json();
        if (!mounted) return;
        if (json && json.success) {
          setCanteenLedger(json.transactions || []);
        } else {
          setCanteenLedger([]);
        }
      } catch (err) {
        console.error('Failed to load canteen ledger', err);
        setCanteenLedger([]);
      } finally {
        if (mounted) setCanteenLoading(false);
      }
    };
    fetchCanteenLedger();
    const tid = setInterval(fetchCanteenLedger, 30000);
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  // Fetch BOTH event attendance rewards AND class attendance
  useEffect(() => {
    if (!student || !student.roll) {
      console.log('📝 [FETCH] Skipping attendance rewards - no student or roll');
      return;
    }
    let mounted = true;
    const fetchAllAttendanceRewards = async () => {
      setRewardsLoading(true);
      try {
        console.log('\n========== 📝 ALL ATTENDANCE REWARDS FETCH =========');
        console.log(`📝 [FETCH] Student:`, { 
          id: student._id, 
          roll: student.roll,
          name: student.name 
        });
        
        const query = `studentId=${encodeURIComponent(student._id || student.roll)}&roll=${encodeURIComponent(student.roll)}&limit=120`;
        
        // Fetch event attendance rewards (from blockchain)
        console.log('📝 Fetching event attendance rewards...');
        let eventRewards = [];
        try {
          let r;
          const eventUrl = `/api/attendance/ledger/student?${query}`;
          try { 
            r = await fetch(`http://localhost:5000${eventUrl}`); 
          }
          catch (e) { 
            r = await fetch(eventUrl); 
          }
          
          if (r.ok) {
            const json = await r.json();
            if (json && json.success && json.entries) {
              eventRewards = json.entries || [];
              console.log(`📝 Got ${eventRewards.length} event attendance rewards`);
            }
          }
        } catch (err) {
          console.warn('⚠️ Failed to fetch event rewards:', err.message);
        }
        
        // Fetch class attendance rewards (from regular attendance)
        console.log('📝 Fetching class attendance rewards...');
        let classRewards = [];
        try {
          let r;
          const classUrl = `/api/attendance/class/student?${query}`;
          try { 
            r = await fetch(`http://localhost:5000${classUrl}`); 
          }
          catch (e) { 
            r = await fetch(classUrl); 
          }
          
          if (r.ok) {
            const json = await r.json();
            if (json && json.success && json.entries) {
              classRewards = json.entries || [];
              console.log(`📝 Got ${classRewards.length} class attendance rewards`);
            }
          }
        } catch (err) {
          console.warn('⚠️ Failed to fetch class rewards:', err.message);
        }
        
        if (!mounted) {
          console.log('📝 Component unmounted, ignoring');
          return;
        }
        
        // Merge and sort by timestamp
        const allRewards = [...eventRewards, ...classRewards].sort((a, b) => {
          const timeA = new Date(a.timestamp || 0).getTime();
          const timeB = new Date(b.timestamp || 0).getTime();
          return timeB - timeA; // Newest first
        });
        
        console.log(`📝 ✅ Total rewards: ${allRewards.length} (${eventRewards.length} events + ${classRewards.length} classes)`);
        setAttendanceRewards(allRewards);
        
        // Calculate statistics
        const totalRewards = allRewards.length;
        const totalEduCoinsEarned = allRewards.reduce((sum, entry) => sum + Number(entry.eduCoins || 0), 0);
        setRewardsStats({ totalRewards, totalEduCoinsEarned });
        
        console.log('========== END FETCH =========\n');
      } catch (err) {
        console.error('❌ Failed to load attendance rewards', err);
        setAttendanceRewards([]);
        setRewardsStats({ totalRewards: 0, totalEduCoinsEarned: 0 });
      } finally {
        if (mounted) setRewardsLoading(false);
      }
    };
    fetchAllAttendanceRewards();
    const tid = setInterval(fetchAllAttendanceRewards, 30000);
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  // Fetch library ledger (blockchain transactions from library system)
  useEffect(() => {
    if (!student || !student.roll) {
      console.log('🔍 [FETCH] Skipping - no student or roll');
      return;
    }
    let mounted = true;
    const fetchLibraryLedger = async () => {
      setLibraryLoading(true);
      try {
        console.log('\n========== 🔍 LIBRARY LEDGER FETCH =========');
        console.log(`🔍 [FETCH] Student info:`, { 
          id: student._id, 
          roll: student.roll,
          name: student.name 
        });
        
        let r;
        const query = `studentId=${encodeURIComponent(student._id || student.roll)}&roll=${encodeURIComponent(student.roll)}&limit=120`;
        const url = `/api/library/ledger/student?${query}`;
        console.log(`🔍 [FETCH] URL:`, url);
        
        try { 
          r = await fetch(`http://localhost:5000${url}`); 
        }
        catch (e) { 
          console.log('🔍 [FETCH] Localhost failed, trying relative path');
          r = await fetch(url); 
        }
        
        console.log(`🔍 [FETCH] Response status:`, r.status);
        const json = await r.json();
        console.log(`🔍 [FETCH] Response data:`, json);
        
        if (!mounted) {
          console.log('🔍 [FETCH] Component unmounted, ignoring response');
          return;
        }
        
        if (json && json.success) {
          console.log(`🔍 [FETCH] ✅ Success - setting ${json.entries?.length || 0} entries`);
          setLibraryLedger(json.entries || []);
        } else {
          console.log(`🔍 [FETCH] ⚠️ Failed response:`, json);
          setLibraryLedger([]);
        }
        console.log('========== END FETCH =========\n');
      } catch (err) {
        console.error('❌ Failed to load library ledger', err);
        setLibraryLedger([]);
      } finally {
        if (mounted) setLibraryLoading(false);
      }
    };
    fetchLibraryLedger();
    const tid = setInterval(fetchLibraryLedger, 30000);
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  // Fetch stationary ledger (blockchain transactions from stationary system)
  useEffect(() => {
    if (!student || !student.roll) return;
    let mounted = true;
    const fetchStationaryLedger = async () => {
      setStationaryLoading(true);
      try {
        let r;
        try { r = await fetch(`http://localhost:5000/api/admin/transactions?studentRoll=${encodeURIComponent(student.roll)}&createdBy=stationary&limit=100`); }
        catch (e) { r = await fetch(`/api/admin/transactions?studentRoll=${encodeURIComponent(student.roll)}&createdBy=stationary&limit=100`); }
        const json = await r.json();
        if (!mounted) return;
        if (json && json.success) {
          setStationaryLedger(json.transactions || []);
        } else {
          setStationaryLedger([]);
        }
      } catch (err) {
        console.error('Failed to load stationary ledger', err);
        setStationaryLedger([]);
      } finally {
        if (mounted) setStationaryLoading(false);
      }
    };
    fetchStationaryLedger();
    const tid = setInterval(fetchStationaryLedger, 30000);
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  // Fetch parent deposit ledger (wallet credits from parent deposits)
  useEffect(() => {
    if (!student || !student.roll) return;
    let mounted = true;
    const seenKey = `parentLedgerSeen:${String(student.roll || student._id || '')}`;

    const getLatestParentTimestamp = (list) => {
      const times = (list || []).map((tx) => {
        const raw = tx?.timestamp || tx?.createdAt || tx?.date;
        const ms = raw ? new Date(raw).getTime() : NaN;
        return Number.isFinite(ms) ? ms : NaN;
      }).filter(Number.isFinite);
      return times.length ? new Date(Math.max(...times)).toISOString() : null;
    };

    const markParentLedgerSeen = (list) => {
      const latest = getLatestParentTimestamp(list);
      if (latest) localStorage.setItem(seenKey, latest);
      setParentNotificationCount(0);
    };

    const fetchParentLedger = async () => {
      setParentLoading(true);
      try {
        let r;
        try { r = await fetch(`http://localhost:5000/api/admin/transactions?studentRoll=${encodeURIComponent(student.roll)}&limit=200`); }
        catch (e) { r = await fetch(`/api/admin/transactions?studentRoll=${encodeURIComponent(student.roll)}&limit=200`); }
        const json = await r.json();
        if (!mounted) return;
        if (json && json.success) {
          const list = Array.isArray(json.transactions) ? json.transactions : [];
          const parentOnly = list.filter((tx) => {
            const createdBy = String(tx?.createdBy || '').toLowerCase();
            const desc = String(tx?.description || '').toLowerCase();
            const hasParentMeta = Boolean(tx?.meta && (
              tx.meta.depositAmount !== undefined ||
              tx.meta.coinsAdded !== undefined ||
              tx.meta.parentName ||
              tx.meta.parentPhone
            ));
            return createdBy === 'parent' || createdBy === 'admission' || hasParentMeta || desc.includes('parent deposit') || desc.includes('admission deposit');
          });
          setParentLedger(parentOnly);

          if (activeLedger === 'parent') {
            markParentLedgerSeen(parentOnly);
          } else {
            const lastSeen = localStorage.getItem(seenKey);
            if (!lastSeen) {
              // First load: mark existing rows as seen to avoid old notifications.
              markParentLedgerSeen(parentOnly);
            } else {
              const seenMs = new Date(lastSeen).getTime();
              const unseen = parentOnly.filter((tx) => {
                const raw = tx?.timestamp || tx?.createdAt || tx?.date;
                const txMs = raw ? new Date(raw).getTime() : NaN;
                return Number.isFinite(txMs) && Number.isFinite(seenMs) && txMs > seenMs;
              }).length;
              setParentNotificationCount(unseen);
            }
          }
        } else {
          setParentLedger([]);
          setParentNotificationCount(0);
        }
      } catch (err) {
        console.error('Failed to load parent ledger', err);
        setParentLedger([]);
        setParentNotificationCount(0);
      } finally {
        if (mounted) setParentLoading(false);
      }
    };
    fetchParentLedger();
    const tid = setInterval(fetchParentLedger, 30000);
    return () => { mounted = false; clearInterval(tid); };
  }, [student, activeLedger]);

  // SSE subscription for real-time coin updates (try backend absolute URL first, then fallback)
  useEffect(() => {
    if (!student || !student.roll) return;
    const path = `/api/admin/coins/subscribe?roll=${encodeURIComponent(student.roll)}`;
    const candidates = [
      `http://localhost:5000${path}`,
      path
    ];

    let es = null;
    let aborted = false;
    let fallbackPollId = null;

    const tryConnect = (idx) => {
      if (aborted || idx >= candidates.length) return;
      const url = candidates[idx];
      try {
        const conn = new EventSource(url);
        let opened = false;
        const openTimer = setTimeout(() => {
          if (!opened) {
            // no open within timeout -> close and try next
            try { conn.close(); } catch (e) {}
            tryConnect(idx + 1);
          }
        }, 2000);

        conn.onopen = () => {
          opened = true;
          clearTimeout(openTimer);
          es = conn;
          console.log('SSE coins connected to', url);
          // stop fallback polling if any
          if (fallbackPollId) { clearInterval(fallbackPollId); fallbackPollId = null; }
        };

        conn.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            // Update student coins when provided
            if (data && data.roll && data.roll === student.roll) {
              setStudent(prev => {
                if (!prev) return prev;
                if (typeof prev.coins === 'number' && prev.coins === data.coins) return prev;
                return { ...prev, coins: data.coins };
              });
            }

            // If the server sent an eventId + requestStatus, update the matching event participant locally
            if (data && data.eventId && data.requestStatus) {
              const evId = String(data.eventId);
              const status = String(data.requestStatus).toLowerCase();
              setMyEvents(prev => {
                if (!Array.isArray(prev)) return prev;
                return prev.map(ev => {
                  if (String(ev._id) !== evId) return ev;
                  const copy = { ...ev };
                  copy.participants = (copy.participants || []).map(p => {
                    try {
                      const sid = String(student._id || '');
                      const sroll = String(student.roll || '').trim();
                      const matches = (p.studentId && String(p.studentId) === sid) || (p.roll && String(p.roll).trim() === sroll);
                      if (!matches) return p;
                      const newP = { ...p };
                      if (status === 'confirmed') {
                        newP.eduCoinStatus = 'confirmed';
                        newP.coinsAwarded = Number(data.educoinAmount || data.coins || newP.coinsAwarded || 0);
                        newP.coinsPending = 0;
                      } else if (status === 'rejected') {
                        newP.eduCoinStatus = 'rejected';
                        newP.coinsPending = 0;
                        newP.coinsAwarded = 0;
                      }
                      return newP;
                    } catch (e) { return p; }
                  });
                  return copy;
                });
              });
              // also update opened event modal if it's the same event
              try {
                setSelectedEvent(prevEv => {
                  if (!prevEv || String(prevEv._id) !== evId) return prevEv;
                  const copy = { ...prevEv };
                  copy.participants = (copy.participants || []).map(p => {
                    try {
                      const sid = String(student._id || '');
                      const sroll = String(student.roll || '').trim();
                      const matches = (p.studentId && String(p.studentId) === sid) || (p.roll && String(p.roll).trim() === sroll);
                      if (!matches) return p;
                      const newP = { ...p };
                      if (status === 'confirmed') {
                        newP.eduCoinStatus = 'confirmed';
                        newP.coinsAwarded = Number(data.educoinAmount || data.coins || newP.coinsAwarded || 0);
                        newP.coinsPending = 0;
                      } else if (status === 'rejected') {
                        newP.eduCoinStatus = 'rejected';
                        newP.coinsPending = 0;
                        newP.coinsAwarded = 0;
                      }
                      return newP;
                    } catch (e) { return p; }
                  });
                  // also update participantEntry if relevant
                  try {
                    const sid = String(student._id || '');
                    const sroll = String(student.roll || '').trim();
                    const p = (copy.participants || []).find(pp => (pp.studentId && String(pp.studentId) === sid) || (pp.roll && String(pp.roll) === sroll));
                    if (p) setParticipantEntry(p);
                  } catch (e) { /* ignore */ }
                  return copy;
                });
              } catch (e) { /* ignore */ }
            }
          } catch (err) { /* ignore parse errors */ }
        };

        conn.onerror = (err) => {
          console.warn('SSE coins error from', url, err);
          try { conn.close(); } catch (e) {}
          if (!opened) {
            // try the next candidate
            tryConnect(idx + 1);
          }
          // start fallback polling if we've exhausted candidates
          if (idx === candidates.length - 1 && !fallbackPollId) {
            // poll coins every 5s and only update when coin value changes to avoid frequent re-renders
            fallbackPollId = setInterval(async () => {
              try {
                const identifier = student._id || student.roll;
                let r;
                try { r = await fetch(`http://localhost:5000/api/admin/student/${encodeURIComponent(identifier)}`); }
                catch (e) { r = await fetch(`/api/admin/student/${encodeURIComponent(identifier)}`); }
                const json = await r.json();
                if (json && json.success && json.student) {
                  const newCoins = json.student.coins;
                  setStudent(prev => {
                    if (!prev) return prev;
                    if (typeof prev.coins === 'number' && prev.coins === newCoins) return prev;
                    return { ...prev, coins: newCoins };
                  });
                  // show toast + small animation for student when confirmed
                  try {
                    if (status === 'confirmed') {
                      showToast('✅ Reward credited for your event', 'success');
                      // add a transient animation key for this event so UI can pulse if desired
                      setTimeout(() => {}, 10);
                    } else if (status === 'rejected') {
                      showToast('🔴 Your EduCoin request was rejected', 'error');
                    }
                  } catch (e) { /* ignore toast errors */ }
                }
              } catch (e) { /* ignore */ }
            }, 5000);
          }
        };
      } catch (err) {
        // constructor may throw for invalid URL
        console.warn('EventSource constructor failed for', url, err);
        tryConnect(idx + 1);
      }
    };

    tryConnect(0);

    return () => {
      aborted = true;
      if (es) try { es.close(); } catch (e) {}
      if (fallbackPollId) try { clearInterval(fallbackPollId); } catch (e) {}
    };
  }, [student && student.roll]);

  // Listen for global student updates dispatched by other pages (e.g., when teacher credits coins)
  useEffect(() => {
    const handler = (e) => {
      try {
        const updated = e.detail && e.detail.student;
        if (!updated) return;
        const currentIds = new Set([
          String(student?._id || '').trim(),
          String(student?.roll || '').trim()
        ].filter(Boolean));
        const updatedIds = new Set([
          String(updated._id || '').trim(),
          String(updated.roll || '').trim()
        ].filter(Boolean));
        const matches = [...updatedIds].some((id) => currentIds.has(id));
        if (!matches) return;

        setStudent((prev) => {
          if (!prev) return updated;
          return { ...prev, ...updated };
        });
        refreshStudentDetails();
        if (walletOpen) refreshStudentTransactions();
      } catch (err) { /* ignore */ }
    };
    window.addEventListener('studentUpdated', handler);
    return () => window.removeEventListener('studentUpdated', handler);
  }, [student, walletOpen]);

  // poll student details (to pick up updated coins) every 10s
  useEffect(() => {
    if (!student) return;
    let mounted = true;
    const fetchDetails = async () => {
      try {
        const identifier = student._id || student.roll;
        let r;
        try { r = await fetch(`http://localhost:5000/api/admin/student/${encodeURIComponent(identifier)}`); }
        catch (e) { r = await fetch(`/api/admin/student/${encodeURIComponent(identifier)}`); }
        const json = await r.json();
        if (mounted && json && json.success && json.student) {
          setStudent(prev => {
            if (!prev) return json.student;
            // avoid replacing state if the core fields didn't change
            if (
              prev.coins === json.student.coins &&
              prev.wallet_balance === json.student.wallet_balance &&
              prev.email === json.student.email &&
              prev.name === json.student.name
            ) return prev;
            return json.student;
          });
        }
      } catch (err) {
        // ignore polling errors
      }
    };
    fetchDetails();
    const tid = setInterval(fetchDetails, 10000);
    return () => { mounted = false; clearInterval(tid); };
  }, [student]);

  async function refreshStudentTransactions() {
    if (!student) return;
    try {
      const params = new URLSearchParams();
      if (student._id) params.set('studentId', student._id);
      if (student.roll) params.set('studentRoll', student.roll);
      params.set('limit', '200');
      const query = params.toString();
      let r;
      try { r = await fetch(`http://localhost:5000/api/admin/transactions?${query}`); }
      catch (e) { r = await fetch(`/api/admin/transactions?${query}`); }
      const js = await r.json();
      const list = js && js.success && Array.isArray(js.transactions) ? js.transactions : [];
      list.sort((a, b) => new Date(b.timestamp || b.createdAt || 0).getTime() - new Date(a.timestamp || a.createdAt || 0).getTime());
      setTransactions(list);
    } catch (err) {
      console.error('Failed to load transactions', err);
      setTransactions([]);
    }
  }

  async function refreshStudentDetails() {
    if (!student) return;
    try {
      const identifier = student._id || student.roll;
      let r;
      try { r = await fetch(`http://localhost:5000/api/admin/student/${encodeURIComponent(identifier)}`); }
      catch (e) { r = await fetch(`/api/admin/student/${encodeURIComponent(identifier)}`); }
      const json = await r.json();
      if (json && json.success && json.student) {
        setStudent(prev => {
          if (!prev) return json.student;
          if (
            prev.coins === json.student.coins &&
            prev.wallet_balance === json.student.wallet_balance &&
            prev.email === json.student.email &&
            prev.name === json.student.name
          ) return prev;
          return json.student;
        });
      }
    } catch (err) {
      console.error('Failed to refresh student details', err);
    }
  }

  // fetch transactions when wallet modal opens
  // IMPORTANT: This fetches ONLY this student's DEBIT transactions (what they paid)
  // Each student has their own individual debit history
  useEffect(() => {
    if (!walletOpen || !student) return;
    let mounted = true;
    (async () => {
      setTxLoading(true);
      try {
        await refreshStudentTransactions();
      } finally {
        if (mounted) setTxLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [walletOpen, student]);

  useEffect(() => {
    if (!student) return;
    const handleTransactionUpdate = () => {
      if (!walletOpen) return;
      refreshStudentTransactions();
      refreshStudentDetails();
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
  }, [student, walletOpen]);

  // open subject modal and fetch session details
  const openSubject = async (subject) => {
    if (!student) return;
    setModalSubject(subject);
    setModalSessions([]);
    setModalOpen(true);
    try {
      const roll = student.roll;
      let r;
      try { r = await fetch(`http://localhost:5000/api/admin/attendance/sessions?roll=${encodeURIComponent(roll)}&subject=${encodeURIComponent(subject)}`); }
      catch (e) { r = await fetch(`/api/admin/attendance/sessions?roll=${encodeURIComponent(roll)}&subject=${encodeURIComponent(subject)}`); }
      const json = await r.json();
      if (json && json.success) setModalSessions(json.sessions || []);
    } catch (err) {
      console.error('Failed to load sessions for subject', subject, err);
    }
  };

  // Open event detail modal for students
  const openEventModal = (ev) => {
    try {
      const now = new Date();
      const start = ev.eventDate ? new Date(ev.eventDate) : null;
      const duration = Number(ev.durationMinutes || 0);
      // compute end time: if duration given, end = start + duration; otherwise end = start
      const end = start ? new Date(start.getTime() + Math.round(duration * 60000)) : null;

      // if start exists and end exists and now is after end => event ended
      if (end && now > end) {
        window.alert('👉 This event has already ended.');
        return;
      }
      // if start exists and no duration and now > start => ended
      if (start && !duration && now > start) {
        window.alert('👉 This event has already ended.');
        return;
      }

      // otherwise allow opening the modal
      setSelectedEvent(ev);
      // find participant entry for this student
      const sid = String(student._id || '');
      const sroll = String(student.roll || '').trim();
      const p = (ev.participants || []).find(pp => (pp.studentId && String(pp.studentId) === sid) || (pp.roll && String(pp.roll) === sroll));
      setParticipantEntry(p || null);
      setEventModalOpen(true);
    } catch (err) {
      console.error('Failed to open event modal', err);
      window.alert('Unable to open event details.');
    }
  };

  // helper to resolve participant identifier for API path
  const participantIdentifier = () => {
    if (!student) return (student && student.roll) || '';
    return student._id || student.roll || '';
  };

  // manage checkin/checkout enabling based on event times
  useEffect(() => {
    if (!eventModalOpen || !selectedEvent) return;
    let mounted = true;
    const ev = selectedEvent;

    const check = () => {
      if (!mounted) return;
      const now = new Date();
      const start = ev.eventDate ? new Date(ev.eventDate) : null;
      const duration = Number(ev.durationMinutes || 0);

      const p = (selectedEvent.participants || []).find(pp => (pp.studentId && String(pp.studentId) === String(student._id)) || (pp.roll && String(pp.roll) === String(student.roll)));
      setParticipantEntry(p || null);

      // Check-in enable: compare full timestamps against start/end.
      // If the event has duration (>0) use that to compute end. If duration is zero/absent, allow a small default window (5 minutes) after start.
      let ci = false;
      let msg = '';
      if (start) {
        const effectiveEnd = duration > 0 ? new Date(start.getTime() + Math.round(duration * 60000)) : new Date(start.getTime() + 5 * 60 * 1000);
        if (now < start) {
          // event hasn't started yet
          ci = false;
          msg = 'Event not started yet.';
        } else if (now > effectiveEnd) {
          // event is over
          ci = false;
          msg = 'Event is over.';
        } else {
          // now is within start..end window
          ci = !p?.checkedInAt; // only allow check-in if not yet checked in
          msg = '';
        }
      } else {
        // no start time available; conservative default: disable check-in
        ci = false;
        msg = 'Event time not set.';
      }
      setCheckInEnabled(ci);
      setCheckInMessage(msg);

      // Check-out enable: show check-out button only after student has checked in; enable it after 1/4 of event duration has passed since start
      let co = false;
      if (start && duration > 0 && p && p.checkedInAt && !p.checkedOutAt) {
        const checkoutEnableTime = new Date(start.getTime() + Math.round(duration * 0.25 * 60000));
        if (now >= checkoutEnableTime) co = true;
      }
      setCheckOutEnabled(co);
    };

    check();
    const iv = setInterval(check, 5000);
    return () => { mounted = false; clearInterval(iv); };
  }, [eventModalOpen, selectedEvent, student]);

  const doCheckIn = async () => {
    if (!selectedEvent || !student) return;
    try {
      // disable immediately to prevent duplicate clicks
      setCheckInSubmitting(true);
      const id = selectedEvent._id;
      const pid = participantIdentifier();
      const res = await fetch(`/api/events/${id}/participants/${encodeURIComponent(pid)}/checkin`, { method: 'PUT' });
      const js = await res.json();
      if (res.ok && js.success) {
        // update local selectedEvent and participantEntry
        const updated = { ...selectedEvent };
        updated.participants = (updated.participants || []).map(p => {
          if ((p.studentId && String(p.studentId) === String(pid)) || (p.roll && String(p.roll) === String(pid))) return { ...p, checkedInAt: js.participant.checkedInAt };
          return p;
        });
        setSelectedEvent(updated);
        setParticipantEntry(js.participant);
        setCheckInEnabled(false);
        setCheckInSubmitting(false);
      } else {
        console.warn('Check-in failed', js);
        try {
          const msg = js && (js.message || js.error || (typeof js === 'string' ? js : 'Check-in failed'));
          alert(`Check-in failed: ${msg}`);
        } catch (e) { /* ignore */ }
        setCheckInSubmitting(false);
      }
    } catch (err) { console.error('Check-in error', err); setCheckInSubmitting(false); }
  };

  const doCheckOut = async () => {
    if (!selectedEvent || !student) return;
    try {
      const id = selectedEvent._id;
      const pid = participantIdentifier();
      const res = await fetch(`/api/events/${id}/participants/${encodeURIComponent(pid)}/checkout`, { method: 'PUT' });
      const js = await res.json();
      if (res.ok && js.success) {
        const updated = { ...selectedEvent };
        updated.participants = (updated.participants || []).map(p => {
          if ((p.studentId && String(p.studentId) === String(pid)) || (p.roll && String(p.roll) === String(pid))) return { ...p, checkedOutAt: js.participant.checkedOutAt, durationMinutes: js.participant.durationMinutes, attended: js.participant.attended, coinsAwarded: js.participant.coinsAwarded };
          return p;
        });
        setSelectedEvent(updated);
        setParticipantEntry(js.participant);
        // disable both
        setCheckInEnabled(false);
        setCheckOutEnabled(false);
      } else {
        console.warn('Check-out failed', js);
        try {
          const msg = js && (js.message || js.error || (typeof js === 'string' ? js : 'Check-out failed'));
          alert(`Check-out failed: ${msg}`);
        } catch (e) { /* ignore */ }
      }
    } catch (err) { console.error('Check-out error', err); }
  };

  if (loading) return <div style={{ padding: 24 }}>Loading student details…</div>;

  if (!student) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <h1>Welcome to the Student Home Page!</h1>
        <p>Please login to view your details.</p>
      </div>
    );
  }

  const baseCoins = Number(student?.coins || 0);
  const walletCoins = Number(student?.wallet_balance || 0);
  const totalEduCoins = baseCoins + walletCoins;
  const getParentDepositAmount = (tx) => Number(tx?.meta?.depositAmount || tx?.items?.[0]?.price || 0);
  const getParentCoins = (tx) => {
    const rupees = getParentDepositAmount(tx);
    if (Number.isFinite(rupees) && rupees > 0) return Number(rupees.toFixed(2));
    return Number(tx?.creditAmount || tx?.meta?.coinsAdded || 0);
  };
  const formatEd = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  return (
    <div style={{ padding: '24px' }}>
      {/* Wallet icon top-right */}
      <div style={{ position: 'fixed', top: 14, right: 14, zIndex: 1200 }}>
        <button
          onClick={() => setWalletOpen(true)}
          title="Wallet"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderRadius: 12,
            border: '1px solid #e5e7eb',
            background: '#fff',
            boxShadow: '0 6px 18px rgba(15,23,42,0.08)',
            minWidth: 92,
            justifyContent: 'center'
          }}
        >
          <span style={{ fontSize: 22 }}>💼</span>
          <span style={{ fontWeight: 800, fontSize: 18 }}>{totalEduCoins}</span>
        </button>
      </div>
      <h1 style={{ marginBottom: 8 }}>Hello {student.name}, welcome to your dashboard</h1>
      <h2 style={{ marginTop: 0, fontSize: '1rem', color: '#374151' }}>Student Details</h2>
      
      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      {/* Two-column layout: profile on the left (top-left corner) and attendance summary to its right */}
      <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', marginTop: 12, flexWrap: 'wrap', maxWidth: 1100 }}>
        {/* Left: Profile card */}
        <aside style={{ width: 320, background: '#fff', padding: 12, borderRadius: 8, boxShadow: '0 6px 18px rgba(15,23,42,0.04)' }}>
          <div style={{ textAlign: 'center' }}>
            {student.imageUrl ? (
              <img src={student.imageUrl} alt={student.name} style={{ width: 160, height: 160, objectFit: 'cover', borderRadius: 8 }} />
            ) : (
              <div style={{ width: 160, height: 160, background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>No Photo</div>
            )}
          </div>
          <div style={{ marginTop: 12, textAlign: 'left' }}>
            <p style={{ margin: '6px 0' }}><strong>Name:</strong> {student.name}</p>
            <p style={{ margin: '6px 0' }}><strong>Roll:</strong> {student.roll}</p>
            <p style={{ margin: '6px 0' }}><strong>Dept:</strong> {student.dept}</p>
            <p style={{ margin: '6px 0' }}><strong>Section:</strong> {student.section || '-'}</p>
            <p style={{ margin: '6px 0' }}><strong>Semester:</strong> {student.sem}</p>
            <p style={{ margin: '6px 0' }}><strong>Email:</strong> {student.email}</p>
            <p style={{ margin: '6px 0' }}><strong>EduCoins:</strong> {totalEduCoins}</p>
          </div>
          {/* Student's assigned events */}
          <div style={{ marginTop: 16 }}>
            <h3 style={{ margin: '8px 0 10px', fontSize: 16 }}>My Events</h3>
            {eventsLoading ? (
              <div style={{ color: '#6b7280' }}>Loading events…</div>
            ) : (
              myEvents && myEvents.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {myEvents.map((ev) => {
                    const now = new Date();
                    const start = ev.eventDate ? new Date(ev.eventDate) : null;
                    const duration = Number(ev.durationMinutes || 0);
                    const end = start ? new Date(start.getTime() + Math.round(duration * 60000)) : null;
                    let status = 'upcoming';
                    if (start && end) {
                      if (now > end) status = 'ended';
                      else if (now >= start && now <= end) status = 'ongoing';
                      else status = 'upcoming';
                    } else if (start) {
                      status = now > start ? 'ended' : 'upcoming';
                    }

                    // resolve participant once per card
                    const sid = String(student._id || '');
                    const sroll = String(student.roll || '').trim();
                    const participant = (ev.participants || []).find(pp => (pp.studentId && String(pp.studentId) === sid) || (pp.roll && String(pp.roll).trim() === sroll));


                    // Enhanced certificate download conditions
                    const teacherApproval = participant && (participant.teacherApproval === true || String(participant.eduCoinStatus).toLowerCase() === 'confirmed');
                    const rewardStatus = (participant && (participant.rewardStatus || '').toLowerCase()) || (String(participant.eduCoinStatus).toLowerCase() === 'confirmed' ? 'credited' : '');
                    const certificateGenerated = participant && (participant.certificateGenerated === true || String(participant.eduCoinStatus).toLowerCase() === 'confirmed');
                    const completed = teacherApproval && rewardStatus === 'credited' && certificateGenerated;
                    const ended = (() => {
                      const now = new Date();
                      const start = ev.eventDate ? new Date(ev.eventDate) : null;
                      const duration = Number(ev.durationMinutes || 0);
                      const end = start ? new Date(start.getTime() + Math.round(duration * 60000)) : null;
                      return end ? now > end : (start ? now > start : false);
                    })();
                    // Cards are always enabled; only show tick if credited/confirmed/approved
                    const isCredited = participant && ['credited', 'confirmed', 'approved'].includes(String(participant.eduCoinStatus).toLowerCase());
                    const disableCard = false;

                    // Certificate download logic
                    const canDownloadCertificate = completed;
                    const handleDownloadCertificate = () => {
                      import('jspdf').then(jsPDFModule => {
                        const jsPDF = jsPDFModule.default || jsPDFModule.jsPDF;
                        const width = 693, height = 535;
                        const doc = new jsPDF({ orientation: 'landscape', unit: 'px', format: [width, height] });

                        // Soft white background
                        doc.setFillColor(255, 255, 255);
                        doc.rect(0, 0, width, height, 'F');

                        // Diagonal blue and gold ribbons (top-left, bottom-right)
                        doc.setDrawColor(0, 0, 128); // deep blue
                        doc.setFillColor(0, 32, 96);
                        doc.triangle(0, 0, 0, 90, 120, 0, 'F');
                        doc.setFillColor(212, 175, 55); // gold
                        doc.triangle(0, 0, 0, 40, 60, 0, 'F');
                        doc.setFillColor(0, 32, 96);
                        doc.triangle(width, height, width, height-90, width-120, height, 'F');
                        doc.setFillColor(212, 175, 55);
                        doc.triangle(width, height, width, height-40, width-60, height, 'F');

                        // Thin gold corner lines
                        doc.setDrawColor(212, 175, 55);
                        doc.setLineWidth(2);
                        doc.line(20, 20, 60, 20); doc.line(20, 20, 20, 60); // top-left
                        doc.line(width-20, 20, width-60, 20); doc.line(width-20, 20, width-20, 60); // top-right
                        doc.line(20, height-20, 60, height-20); doc.line(20, height-20, 20, height-60); // bottom-left
                        doc.line(width-20, height-20, width-60, height-20); doc.line(width-20, height-20, width-20, height-60); // bottom-right

                        // Title
                        doc.setTextColor(24, 36, 72);
                        doc.setFont('times', 'bold');
                        doc.setFontSize(44);
                        doc.text('CERTIFICATE', width/2, 110, { align: 'center' });
                        doc.setFont('times', 'normal');
                        doc.setFontSize(20);
                        doc.text('OF PARTICIPATION', width/2, 140, { align: 'center' });

                        // Subtitle
                        doc.setFontSize(16);
                        doc.text('This certificate is awarded to', width/2, 180, { align: 'center' });

                        // Student Name (cursive/script)
                        doc.setFont('helvetica', 'italic');
                        doc.setFontSize(36);
                        doc.setTextColor(24, 36, 72);
                        doc.text(student.name, width/2, 225, { align: 'center' });

                        // Participation statement
                        doc.setFont('times', 'normal');
                        doc.setFontSize(16);
                        doc.setTextColor(60, 60, 60);
                        const eventDate = ev.eventDate ? new Date(ev.eventDate).toLocaleDateString() : 'TBD';
                        const dept = student.department || student.dept || '-';
                        doc.text(`For successfully participating in ${ev.title} held on ${eventDate} (${dept})`, width/2, 255, { align: 'center' });

                        // Golden seal/badge (use emoji as placeholder)
                        doc.setFontSize(40);
                        doc.text('🏅', width/2, height-110, { align: 'center' });

                        // Signature lines
                        doc.setDrawColor(60, 60, 60);
                        doc.setLineWidth(1);
                        doc.line(60, height-80, 220, height-80); // left
                        doc.line(width-220, height-80, width-60, height-80); // right
                        doc.setFontSize(14);
                        doc.setTextColor(60, 60, 60);
                        doc.text('SIGNATURE', 140, height-60, { align: 'center' });
                        doc.text('SIGNATURE', width-140, height-60, { align: 'center' });

                        // Save as PDF
                        doc.save(`Certificate_${ev.title.replace(/\s+/g, '_')}_${student.name.replace(/\s+/g, '_')}.pdf`);
                      });
                    };
                    return (
                      <div
                        key={ev._id}
                        style={{
                          background: '#f8fafc',
                          padding: 10,
                          borderRadius: 8,
                          border: '1px solid #eef2ff',
                          cursor: 'pointer',
                          opacity: 1,
                          pointerEvents: 'auto'
                        }}
                        onClick={() => openEventModal(ev)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 14, color: status === 'ended' ? '#ef4444' : (status === 'ongoing' ? '#f59e0b' : '#16a34a'), fontWeight: 700 }}>
                              {status === 'ended' ? '🔴' : (status === 'ongoing' ? '🕒' : '🟢')}
                            </span>
                            <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                              {ev.title}
                              {isCredited ? (
                                <span style={{ color: '#16a34a', fontSize: 14, marginLeft: 6 }}>✓</span>
                              ) : null}
                            </strong>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ color: '#065f46', fontWeight: 700 }}>{(typeof ev.rewardCoins === 'number') ? `${ev.rewardCoins} EduCoins` : ''}</div>
                            {participant && String(participant.eduCoinStatus).toLowerCase() === 'confirmed' && (
                              <div style={{ background: '#ecfdf5', color: '#065f46', padding: '4px 8px', borderRadius: 999, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <span style={{ fontSize: 12 }}>✓</span>
                                <span>Credited</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ color: '#6b7280', fontSize: 13, marginTop: 6 }}>
                          {ev.type || '—'} • {ev.eventDate ? new Date(ev.eventDate).toLocaleString() : 'TBD'} {ev.startTime ? ` • ${ev.startTime}` : ''}
                        </div>
                        {/* Student Send Educoin Request button — only visible when event ended and this student participated and no existing pending/confirmed/rejected status */}
                        {(() => {
                          try {
                            const p = participant;
                            const now = new Date();
                            const start = ev.eventDate ? new Date(ev.eventDate) : null;
                            const duration = Number(ev.durationMinutes || 0);
                            const end = start ? new Date(start.getTime() + Math.round(duration * 60000)) : null;
                            const ended = end ? now > end : (start ? now > start : false);
                            // require that the student has checked out before allowing a request to be sent
                            // show the request button when event ended and student hasn't sent a request yet
                            // Only show the Send Educoin Request button when:
                            // - the event has ended
                            // - the student is a participant
                            // - the student has NOT checked out (per request: hide buttons after checkout)
                            // - and there is no existing request/status (pending/confirmed/rejected)
                            const showButton = ended && p && !p.checkedOutAt && !(String(p.eduCoinStatus).toLowerCase() === 'pending' || String(p.eduCoinStatus).toLowerCase() === 'confirmed' || String(p.eduCoinStatus).toLowerCase() === 'rejected');
                            if (!showButton) {
                              // if request already sent show a label depending on status
                              if (p && String(p.eduCoinStatus).toLowerCase() === 'pending') return <div style={{ marginTop: 8, color: '#92400e', fontSize: 13 }}>🟡 Request Sent (Waiting for teacher approval)</div>;
                              if (p) {
                                const isCredited = ['approved', 'confirmed', 'credited'].includes(String(p.eduCoinStatus).toLowerCase());
                                return (
                                  <>
                                    {isCredited ? (
                                      <>
                                        <div style={{ marginTop: 8, color: '#065f46', fontSize: 13 }}>✅ Reward Credited</div>
                                        <button
                                          style={{ marginTop: 8, background: '#6366f1', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 16px', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
                                          onClick={e => { e.stopPropagation(); handleDownloadCertificate(); }}
                                          title={'Download your certificate'}
                                        >
                                          Download Certificate
                                        </button>
                                      </>
                                    ) : (
                                      <div style={{ marginTop: 8, color: '#92400e', fontSize: 13 }}>🟡 Approval Pending</div>
                                    )}
                                  </>
                                );
                              }
                              if (p && String(p.eduCoinStatus).toLowerCase() === 'rejected') return <div style={{ marginTop: 8, color: '#991b1b', fontSize: 13 }}>🔴 Request Rejected</div>;
                              return null;
                            }
                            return (
                              <div style={{ marginTop: 10 }}>
                                <SendEducoinButton ev={ev} student={student} onRequested={(updatedParticipant) => {
                                  // update myEvents list to reflect pending status
                                  setMyEvents(prev => (prev || []).map(item => {
                                    if (String(item._id) !== String(ev._id)) return item;
                                    const copy = { ...item };
                                    copy.participants = (copy.participants || []).map(pp => {
                                      if ((pp.studentId && String(pp.studentId) === String(student._id)) || (pp.roll && String(pp.roll) === String(student.roll))) {
                                        return { ...pp, eduCoinStatus: 'pending', coinsPending: ev.rewardCoins || pp.coinsPending || 0 };
                                      }
                                      return pp;
                                    });
                                    return copy;
                                  }));
                                }} />
                              </div>
                            );
                          } catch (err) { return null; }
                        })()}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ color: '#6b7280' }}>No events assigned by your teacher yet.</div>
              )
            )}
          </div>
        </aside>

        {/* Right: Attendance summary */}
        <main style={{ flex: 1, minWidth: 320 }}>
          <section style={{ textAlign: 'left' }}>
            <h2 style={{ marginBottom: 10, fontWeight: 700 }}>Attendance Summary by Subject</h2>
            {attendanceSummary.length === 0 ? (
              <div style={{ color: '#6b7280' }}>No attendance records yet.</div>
            ) : (
              <div style={{ display: 'flex', gap: 18, flexWrap: 'nowrap', justifyContent: 'flex-start', marginTop: 8, overflowX: 'auto', paddingBottom: 8 }}>
                {attendanceSummary.map(item => {
                  const total = Number(item.total || 0);
                  const present = Number(item.present || 0);
                  const pct = total > 0 ? Math.round((present / total) * 100) : 0;
                  const subjColor = colorForSubject(String(item.subject || ''));
                  return (
                    <div key={item.subject || Math.random()} style={{ width: 180, textAlign: 'center', cursor: 'pointer' }} onClick={() => openSubject(item.subject)}>
                      <SemiCircle percent={pct} label={item.subject || '—'} color={subjColor} />
                      <div style={{ marginTop: 8, fontSize: 13, color: '#374151', fontWeight: 600 }}>{present} / {total} ({pct}%)</div>
                      {/* show internal marks for this subject if available on student */}
                      {student && student.internalMarks && (() => {
                        const key = String(item.subject || '').replace(/\./g, '_');
                        const m = student.internalMarks[key];
                        if (typeof m === 'undefined' || m === null) return null;
                        // m may be a number (legacy) or an object { first, second, third, total }
                        const total = (typeof m === 'object') ? (m.total ?? null) : m;
                        return (typeof total !== 'undefined' && total !== null) ? <div style={{ marginTop: 6, fontSize: 13, color: '#0f172a' }}>Internal: <strong>{total}</strong></div> : null;
                      })()}
                      <div style={{ height: 10, background: '#e5e7eb', borderRadius: 6, overflow: 'hidden', marginTop: 6 }} aria-hidden>
                        <div style={{ width: `${pct}%`, height: '100%', background: subjColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Internal marks overview chart */}
          <section style={{ textAlign: 'left', marginTop: 22 }}>
            <h2 style={{ marginBottom: 10, fontWeight: 700 }}>Internal Marks Overview</h2>
            {(!student || !student.internalMarks || Object.keys(student.internalMarks).length === 0) ? (
              <div style={{ color: '#6b7280' }}>No internal marks recorded yet.</div>
            ) : (
              <InternalMarksBarChart marks={student.internalMarks} />
            )}
          </section>

          {/* Multi-Ledger System with Tabs */}
          <section style={{ textAlign: 'left', marginTop: 32 }}>
            <h2 style={{ marginBottom: 16, fontWeight: 700 }}>Blockchain Ledger - Transaction History</h2>
            
            {/* Tab Navigation */}
            <div style={{ display: 'flex', gap: 8, borderBottom: '2px solid #e5e7eb', marginBottom: 20, flexWrap: 'wrap' }}>
              <button
                onClick={() => setActiveLedger('attendance')}
                style={{
                  padding: '10px 20px',
                  background: activeLedger === 'attendance' ? '#3b82f6' : 'transparent',
                  color: activeLedger === 'attendance' ? '#fff' : '#6b7280',
                  border: 'none',
                  borderBottom: activeLedger === 'attendance' ? '3px solid #3b82f6' : '3px solid transparent',
                  fontWeight: activeLedger === 'attendance' ? 700 : 500,
                  fontSize: 14,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  borderRadius: '4px 4px 0 0'
                }}
              >
                📚 Attendance
              </button>
              <button
                onClick={() => setActiveLedger('canteen')}
                style={{
                  padding: '10px 20px',
                  background: activeLedger === 'canteen' ? '#10b981' : 'transparent',
                  color: activeLedger === 'canteen' ? '#fff' : '#6b7280',
                  border: 'none',
                  borderBottom: activeLedger === 'canteen' ? '3px solid #10b981' : '3px solid transparent',
                  fontWeight: activeLedger === 'canteen' ? 700 : 500,
                  fontSize: 14,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  borderRadius: '4px 4px 0 0'
                }}
              >
                🍔 Canteen
              </button>
              <button
                onClick={() => setActiveLedger('library')}
                style={{
                  padding: '10px 20px',
                  background: activeLedger === 'library' ? '#8b5cf6' : 'transparent',
                  color: activeLedger === 'library' ? '#fff' : '#6b7280',
                  border: 'none',
                  borderBottom: activeLedger === 'library' ? '3px solid #8b5cf6' : '3px solid transparent',
                  fontWeight: activeLedger === 'library' ? 700 : 500,
                  fontSize: 14,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  borderRadius: '4px 4px 0 0'
                }}
              >
                📖 Library
              </button>
              <button
                onClick={() => setActiveLedger('stationary')}
                style={{
                  padding: '10px 20px',
                  background: activeLedger === 'stationary' ? '#f59e0b' : 'transparent',
                  color: activeLedger === 'stationary' ? '#fff' : '#6b7280',
                  border: 'none',
                  borderBottom: activeLedger === 'stationary' ? '3px solid #f59e0b' : '3px solid transparent',
                  fontWeight: activeLedger === 'stationary' ? 700 : 500,
                  fontSize: 14,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  borderRadius: '4px 4px 0 0'
                }}
              >
                ✏️ Stationary
              </button>
              <button
                onClick={() => {
                  setActiveLedger('parent');
                  const seenKey = `parentLedgerSeen:${String(student?.roll || student?._id || '')}`;
                  const times = (parentLedger || []).map((tx) => {
                    const raw = tx?.timestamp || tx?.createdAt || tx?.date;
                    const ms = raw ? new Date(raw).getTime() : NaN;
                    return Number.isFinite(ms) ? ms : NaN;
                  }).filter(Number.isFinite);
                  if (times.length) {
                    localStorage.setItem(seenKey, new Date(Math.max(...times)).toISOString());
                  }
                  setParentNotificationCount(0);
                }}
                style={{
                  padding: '10px 20px',
                  background: activeLedger === 'parent' ? '#06b6d4' : 'transparent',
                  color: activeLedger === 'parent' ? '#fff' : '#6b7280',
                  border: 'none',
                  borderBottom: activeLedger === 'parent' ? '3px solid #06b6d4' : '3px solid transparent',
                  fontWeight: activeLedger === 'parent' ? 700 : 500,
                  fontSize: 14,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  borderRadius: '4px 4px 0 0'
                }}
              >
                👪 Parent {parentNotificationCount > 0 && (
                  <span style={{ marginLeft: 8, background: '#ef4444', color: '#fff', borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>
                    {parentNotificationCount}
                  </span>
                )}
              </button>
            </div>

            {/* Ledger Content - Only show active ledger */}
            <div style={{ minHeight: 300 }}>
              
              {/* ATTENDANCE LEDGER */}
              {activeLedger === 'attendance' && (
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#3b82f6' }}>
                    Attendance Rewards Ledger
                  </h3>
                  {rewardsLoading ? (
                    <div style={{ color: '#6b7280' }}>Loading attendance rewards…</div>
                  ) : attendanceRewards && attendanceRewards.length > 0 ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                        {rewardsStats && (
                          <>
                            <div style={{ background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: 14 }}>
                              <div style={{ fontSize: 12, color: '#1e40af', fontWeight: 600, marginBottom: 4 }}>Total Attendance Rewards</div>
                              <div style={{ fontSize: 28, fontWeight: 800, color: '#1e3a8a' }}>{rewardsStats.totalRewards || 0}</div>
                              <div style={{ fontSize: 11, color: '#3b82f6', marginTop: 2 }}>sessions marked present</div>
                            </div>
                            <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, padding: 14 }}>
                              <div style={{ fontSize: 12, color: '#065f46', fontWeight: 600, marginBottom: 4 }}>EduCoins Earned</div>
                              <div style={{ fontSize: 28, fontWeight: 800, color: '#047857' }}>+{rewardsStats.totalEduCoinsEarned || 0}</div>
                              <div style={{ fontSize: 11, color: '#10b981', marginTop: 2 }}>from attendance</div>
                            </div>
                          </>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8, fontWeight: 500 }}>Recent Transactions</div>
                        {attendanceRewards.slice(0, 10).map((reward, idx) => {
                          const rewardDate = reward.timestamp ? new Date(reward.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown';
                          const blockchainVerified = reward.hash ? '✓ Verified on Blockchain' : '⏳ Pending';
                          const eventName = reward.eventName || 'Event Reward';
                          const coins = Number(reward.eduCoins || 0);
                          
                          return (
                            <div key={idx} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 12 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: '#1f2937' }}>
                                    +{coins} ED credited for {eventName}
                                  </div>
                                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                                    {rewardDate}
                                  </div>
                                  {reward.duration && (
                                    <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                                      Attended for {reward.duration} minutes
                                    </div>
                                  )}
                                </div>
                                <div style={{ textAlign: 'right', whiteSpace: 'nowrap', marginLeft: 10 }}>
                                  <div style={{ fontSize: 16, fontWeight: 800, color: '#10b981', marginBottom: 4 }}>
                                    +{coins} ED
                                  </div>
                                  <div style={{ fontSize: 10, color: '#6b7280' }}>
                                    {blockchainVerified}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: '#6b7280', textAlign: 'center', padding: 40 }}>
                      No attendance rewards yet. Attend classes to earn EduCoins!
                    </div>
                  )}
                </div>
              )}

              {/* CANTEEN LEDGER */}
              {activeLedger === 'canteen' && (
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#10b981' }}>
                    Canteen Transaction Ledger (Blockchain)
                  </h3>
                  {canteenLoading ? (
                    <div style={{ color: '#6b7280' }}>Loading canteen transactions…</div>
                  ) : canteenLedger && canteenLedger.length > 0 ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
                        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 12, color: '#065f46', fontWeight: 600, marginBottom: 4 }}>Total Purchases</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#047857' }}>{canteenLedger.length}</div>
                          <div style={{ fontSize: 11, color: '#10b981', marginTop: 2 }}>transactions</div>
                        </div>
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 12, color: '#991b1b', fontWeight: 600, marginBottom: 4 }}>Total Spent</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#dc2626' }}>
                            {canteenLedger.reduce((sum, tx) => sum + Number(tx.debitAmount || 0), 0)} ED
                          </div>
                          <div style={{ fontSize: 11, color: '#ef4444', marginTop: 2 }}>on food & drinks</div>
                        </div>
                        <div style={{ background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 12, color: '#1e40af', fontWeight: 600, marginBottom: 4 }}>Avg Per Purchase</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#1e3a8a' }}>
                            {canteenLedger.length > 0 ? (canteenLedger.reduce((sum, tx) => sum + Number(tx.debitAmount || 0), 0) / canteenLedger.length).toFixed(1) : 0} ED
                          </div>
                          <div style={{ fontSize: 11, color: '#3b82f6', marginTop: 2 }}>average amount</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8, fontWeight: 500 }}>Recent Transactions (Latest 15)</div>
                        {canteenLedger.slice(0, 15).map((tx, idx) => {
                          const txDate = tx.timestamp ? new Date(tx.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Unknown';
                          const isDebit = Number(tx.debitAmount || 0) > 0;
                          const amount = isDebit ? Number(tx.debitAmount || 0) : Number(tx.creditAmount || 0);
                          const totalItems = (tx.items || []).reduce((sum, item) => sum + (item.quantity || 0), 0);
                          return (
                            <div key={idx} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1f2937' }}>
                                      {tx.description || 'Canteen Purchase'}
                                    </div>
                                    {tx.status === 'completed' && (
                                      <span style={{ fontSize: 10, background: '#10b981', color: '#fff', padding: '2px 6px', borderRadius: 999, fontWeight: 600 }}>✓ SUCCESS</span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3 }}>
                                    {txDate} • {totalItems} item{totalItems !== 1 ? 's' : ''}
                                  </div>
                                  {tx.items && tx.items.length > 0 && (
                                    <div style={{ marginTop: 8, background: '#f9fafb', padding: 8, borderRadius: 6 }}>
                                      {tx.items.map((item, i) => (
                                        <div key={i} style={{ fontSize: 11, color: '#374151', marginBottom: 4 }}>
                                          • <strong>{item.itemName || item.name}</strong> × {item.quantity} @ {item.price} ED = <strong>{item.quantity * item.price} ED</strong>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span>🔗 TxID: {String(tx.txID || tx._id).slice(0, 12)}...</span>
                                    <span style={{ color: '#10b981', fontWeight: 600 }}>✓ Blockchain Verified</span>
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right', marginLeft: 12 }}>
                                  <div style={{ fontSize: 18, fontWeight: 800, color: isDebit ? '#dc2626' : '#10b981' }}>
                                    {isDebit ? '−' : '+'}{amount} ED
                                  </div>
                                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2, fontWeight: 600 }}>
                                    {isDebit ? '💳 SPENT' : '💰 EARNED'}
                                  </div>
                                  {tx.studentBalanceAfter !== undefined && (
                                    <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 4 }}>
                                      Balance: {tx.studentBalanceAfter} ED
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: '#6b7280', textAlign: 'center', padding: 40 }}>
                      <div style={{ fontSize: 48, marginBottom: 12 }}>🍔</div>
                      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No canteen transactions yet</div>
                      <div style={{ fontSize: 14 }}>Purchase food from the canteen to see your transaction history!</div>
                    </div>
                  )}
                </div>
              )}

              {/* LIBRARY LEDGER */}
              {activeLedger === 'library' && (
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#8b5cf6' }}>
                    Library Fine Payment History
                  </h3>
                  {(() => {
                    console.log('📖 [RENDER] Library tab - libraryLoading:', libraryLoading);
                    console.log('📖 [RENDER] Library tab - libraryLedger:', libraryLedger);
                    console.log('📖 [RENDER] Library tab - length:', libraryLedger?.length);
                    console.log('📖 [RENDER] Should show ledger:', libraryLedger && libraryLedger.length > 0);
                  })()}
                  {libraryLoading ? (
                    <div style={{ color: '#6b7280' }}>Loading library transactions…</div>
                  ) : libraryLedger && libraryLedger.length > 0 ? (
                    <>
                      {(() => {
                        const issuedCount = libraryLedger.filter((e) => e.action === 'Issued').length;
                        const returnedCount = libraryLedger.filter((e) => e.action === 'Returned').length;
                        const coinsUsedCount = libraryLedger.filter((e) => e.action === 'Penalty').length;
                        const coinsUsedTotal = libraryLedger.filter((e) => e.action === 'Penalty').reduce((sum, e) => sum + Math.abs(Number(e.eduCoins || 0)), 0);
                        return (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
                            <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 8, padding: 14 }}>
                              <div style={{ fontSize: 12, color: '#5b21b6', fontWeight: 600, marginBottom: 4 }}>Books Issued</div>
                              <div style={{ fontSize: 24, fontWeight: 800, color: '#4c1d95' }}>{issuedCount}</div>
                              <div style={{ fontSize: 11, color: '#8b5cf6', marginTop: 2 }}>verified on-chain</div>
                            </div>
                            <div style={{ background: '#ecfdf5', border: '1px solid #d1fae5', borderRadius: 8, padding: 14 }}>
                              <div style={{ fontSize: 12, color: '#065f46', fontWeight: 600, marginBottom: 4 }}>Books Returned</div>
                              <div style={{ fontSize: 24, fontWeight: 800, color: '#047857' }}>{returnedCount}</div>
                              <div style={{ fontSize: 11, color: '#10b981', marginTop: 2 }}>on-time & late</div>
                            </div>
                            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 14 }}>
                              <div style={{ fontSize: 12, color: '#991b1b', fontWeight: 600, marginBottom: 4 }}>Coins Used to Return</div>
                              <div style={{ fontSize: 24, fontWeight: 800, color: '#dc2626' }}>{coinsUsedTotal} ED</div>
                              <div style={{ fontSize: 11, color: '#ef4444', marginTop: 2 }}>{coinsUsedCount} late return{coinsUsedCount !== 1 ? 's' : ''}</div>
                            </div>
                          </div>
                        );
                      })()}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8, fontWeight: 500 }}>Recent Library Fine Transactions</div>
                        {libraryLedger.slice(0, 18).map((entry, idx) => {
                          const ts = entry.timestamp || entry.date || entry.createdAt;
                          const txDate = ts ? new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Unknown';
                          const amount = Math.abs(Number(entry.eduCoins || entry.amount || 0));
                          const bookName = entry.bookName || 'Book';
                          
                          return (
                            <div key={idx} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                                <div>
                                  <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginBottom: 4 }}>
                                    -{amount} ED debited to Library
                                  </div>
                                  <div style={{ fontSize: 13, color: '#4b5563', marginBottom: 6 }}>
                                    Book: <strong>{bookName}</strong>
                                  </div>
                                  <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 4 }}>
                                    📅 {txDate}
                                  </div>
                                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                                    <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 6, background: '#dcfce7', color: '#166534', border: '1px solid #86efac', fontWeight: 600 }}>
                                      ✓ Verified on Blockchain
                                    </span>
                                    <span style={{ fontSize: 9, color: '#9ca3af' }}>TxID: {String(entry.txId || entry.hash || '').slice(0, 12)}</span>
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontSize: 18, fontWeight: 800, color: '#dc2626' }}>
                                    -{amount} ED
                                  </div>
                                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>Penalty</div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: '#6b7280', textAlign: 'center', padding: 40 }}>
                      <div style={{ fontSize: 48, marginBottom: 12 }}>📖</div>
                      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No library transactions yet</div>
                      <div style={{ fontSize: 14 }}>Issued books, returns, and penalties will appear here once recorded.</div>
                    </div>
                  )}
                </div>
              )}

              {/* STATIONARY LEDGER */}
              {activeLedger === 'stationary' && (
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#f59e0b' }}>
                    Stationary Transaction Ledger
                  </h3>
                  {stationaryLoading ? (
                    <div style={{ color: '#6b7280' }}>Loading stationary transactions…</div>
                  ) : stationaryLedger && stationaryLedger.length > 0 ? (
                    <>
                      <div style={{ marginBottom: 16, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: 14 }}>
                        <div style={{ fontSize: 12, color: '#92400e', fontWeight: 600, marginBottom: 4 }}>Total Transactions</div>
                        <div style={{ fontSize: 28, fontWeight: 800, color: '#d97706' }}>{stationaryLedger.length}</div>
                        <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 2 }}>material purchases</div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8, fontWeight: 500 }}>Recent Transactions</div>
                        {stationaryLedger.slice(0, 15).map((tx, idx) => {
                          const ts = tx.timestamp || tx.date || tx.createdAt;
                          const txDate = ts ? new Date(ts).toLocaleString() : 'Unknown';
                          const isDebit = Number(tx.debitAmount || 0) > 0;
                          const amount = isDebit ? Number(tx.debitAmount || 0) : Number(tx.creditAmount || 0);
                          const items = Array.isArray(tx.items) ? tx.items : [];
                          const explorer = import.meta.env.VITE_TX_EXPLORER || '';
                          const txId = String(tx.txID || tx._id || tx.id || '');
                          return (
                            <div key={idx} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 12 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 11, padding: '2px 6px', border: '1px solid #d1fae5', color: '#047857', background: '#ecfdf5', borderRadius: 6 }}>SUCCESS</span>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1f2937' }}>
                                      {`Stationary purchase${items.length ? ` — ${items[0].quantity || 1}x ${items[0].itemName || items[0].name || 'Item'}` : ''}`}
                                    </div>
                                  </div>
                                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{txDate}</div>
                                  {items.length > 0 && (
                                    <ul style={{ marginTop: 6, fontSize: 12, color: '#374151', paddingLeft: 18 }}>
                                      {items.map((item, i) => {
                                        const qty = Number(item.quantity || item.qty || 1);
                                        const price = Number(item.price || 0);
                                        const subtotal = qty * price;
                                        return (
                                          <li key={i}>• {item.itemName || item.name} × {qty} @ {price} ED = {subtotal} ED</li>
                                        );
                                      })}
                                    </ul>
                                  )}
                                  <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 6 }}>
                                    TxID: {txId.slice(0,8)}… • {explorer ? (<a href={`${explorer}/tx/${txId}`} target="_blank" rel="noreferrer">Blockchain Verified</a>) : '✓ Blockchain verified'}
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontSize: 16, fontWeight: 800, color: '#dc2626' }}>
                                    −{amount} ED
                                  </div>
                                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>Spent</div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: '#6b7280', textAlign: 'center', padding: 40 }}>
                      No stationary transactions yet. Purchase materials to see your transaction history!
                    </div>
                  )}
                </div>
              )}

              {/* PARENT LEDGER */}
              {activeLedger === 'parent' && (
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#0891b2' }}>
                    Parent Wallet Funding Ledger
                  </h3>
                  {parentLoading ? (
                    <div style={{ color: '#6b7280' }}>Loading parent transactions…</div>
                  ) : parentLedger && parentLedger.length > 0 ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
                        <div style={{ background: '#ecfeff', border: '1px solid #a5f3fc', borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 12, color: '#155e75', fontWeight: 600, marginBottom: 4 }}>Total Deposits</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#0e7490' }}>{parentLedger.length}</div>
                          <div style={{ fontSize: 11, color: '#06b6d4', marginTop: 2 }}>wallet funding transactions</div>
                        </div>
                        <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 12, color: '#065f46', fontWeight: 600, marginBottom: 4 }}>Total Money Deposited</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#0f766e' }}>
                            ₹{formatEd(parentLedger.reduce((sum, tx) => sum + getParentDepositAmount(tx), 0))}
                          </div>
                          <div style={{ fontSize: 11, color: '#14b8a6', marginTop: 2 }}>from parent to wallet</div>
                        </div>
                        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: 14 }}>
                          <div style={{ fontSize: 12, color: '#1e3a8a', fontWeight: 600, marginBottom: 4 }}>EduCoins Added</div>
                          <div style={{ fontSize: 24, fontWeight: 800, color: '#1d4ed8' }}>
                            +{formatEd(parentLedger.reduce((sum, tx) => sum + getParentCoins(tx), 0))} ED
                          </div>
                          <div style={{ fontSize: 11, color: '#3b82f6', marginTop: 2 }}>credited to wallet</div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8, fontWeight: 500 }}>Recent Parent Transactions</div>
                        {parentLedger.slice(0, 15).map((tx, idx) => {
                          const ts = tx.timestamp || tx.date || tx.createdAt;
                          const txDate = ts ? new Date(ts).toLocaleString() : 'Unknown';
                          const rupees = getParentDepositAmount(tx);
                          const coins = getParentCoins(tx);
                          const parentName = tx?.meta?.parentName || student?.parentName || 'Parent';
                          const parentPhone = tx?.meta?.parentPhone || student?.parentPhone || '';
                          return (
                            <div key={idx} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 12 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1f2937' }}>
                                    Parent deposit: ₹{formatEd(rupees)} → +{formatEd(coins)} ED
                                  </div>
                                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3 }}>{txDate}</div>
                                  <div style={{ fontSize: 11, color: '#4b5563', marginTop: 6 }}>
                                    By: <strong>{parentName}</strong>{parentPhone ? ` (${parentPhone})` : ''}
                                  </div>
                                  <div style={{ fontSize: 10, color: '#9ca3af', marginTop: 6 }}>
                                    TxID: {String(tx.txID || tx._id || '').slice(0, 10)}...
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontSize: 18, fontWeight: 800, color: '#10b981' }}>+{formatEd(coins)} ED</div>
                                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>Wallet Credit</div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: '#6b7280', textAlign: 'center', padding: 40 }}>
                      No parent wallet transactions yet.
                    </div>
                  )}
                </div>
              )}

            </div>
          </section>


        </main>
      </div>
      {modalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', padding: 18, borderRadius: 8, width: 'min(720px, 96%)', maxHeight: '80vh', overflow: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>{modalSubject || 'Subject'} — Attendance Details</h3>
              <button onClick={() => setModalOpen(false)} style={{ padding: '6px 10px' }}>Close</button>
            </div>
            <div style={{ marginTop: 10 }}>
              <p style={{ margin: 0 }}>
                {(() => {
                  const item = attendanceSummary.find(a => a.subject === modalSubject) || {};
                  return `Classes taken: ${item.total || 0} · Present: ${item.present || 0}`;
                })()}
              </p>
            </div>
            <div style={{ marginTop: 12 }}>
              {modalSessions.length === 0 ? <div style={{ color: '#6b7280' }}>No sessions recorded.</div> : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: 8 }}>Date</th>
                      <th style={{ textAlign: 'left', padding: 8 }}>Time</th>
                      <th style={{ textAlign: 'left', padding: 8 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalSessions.map((s, i) => (
                      <tr key={i} style={{ borderTop: '1px solid #eee' }}>
                        <td style={{ padding: 8 }}>{s.date || '-'}</td>
                        <td style={{ padding: 8 }}>{(s.startTime || '-') + (s.endTime ? `–${s.endTime}` : '')}</td>
                        <td style={{ padding: 8 }}>{s.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Wallet modal */}
      {walletOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1300 }}>
          <div style={{ background: '#fff', padding: 20, borderRadius: 12, width: 380, boxShadow: '0 10px 30px rgba(2,6,23,0.12)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>EduCoin Wallet</h3>
              <button onClick={() => setWalletOpen(false)} style={{ padding: '6px 10px' }}>Close</button>
            </div>
            <div style={{ marginTop: 14 }}>
              <p style={{ margin: 0 }}>Current balance:</p>
              <div style={{ marginTop: 10, fontSize: 36, fontWeight: 800 }}>{totalEduCoins} <span style={{ fontSize: 14, fontWeight: 500, color: '#6b7280' }}>EduCoins</span></div>
            </div>
            <div style={{ marginTop: 16 }}>
              <h4 style={{ margin: '8px 0', fontSize: 15 }}>Recent Transactions</h4>
              {txLoading ? (
                <div style={{ color: '#6b7280' }}>Loading transactions…</div>
              ) : transactions && transactions.length > 0 ? (
                <div style={{ maxHeight: 260, overflow: 'auto', marginTop: 8 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left', padding: '6px 8px', fontSize: 13 }}>Date</th>
                        <th style={{ textAlign: 'left', padding: '6px 8px', fontSize: 13 }}>Items</th>
                        <th style={{ textAlign: 'right', padding: '6px 8px', fontSize: 13 }}>Spent (−ED)</th>
                        <th style={{ textAlign: 'left', padding: '6px 8px', fontSize: 13 }}>Status</th>
                        <th style={{ textAlign: 'right', padding: '6px 8px', fontSize: 13 }}>Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((t) => (
                        <tr key={t.txID || t._id} style={{ borderTop: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px' }}>{t.timestamp ? new Date(t.timestamp).toLocaleString() : ''}</td>
                          <td style={{ padding: '8px' }}>
                            {t.items && t.items.length > 0 
                              ? t.items.map(it => `${it.quantity}x ${it.itemName || it.name}`).join(', ')
                              : t.description || 'Purchase'}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700, color: '#991b1b' }}>−{t.debitAmount || 0} ED</td>
                          <td style={{ padding: '8px', textAlign: 'left' }}>{t.status ? t.status.toUpperCase() : 'UNKNOWN'}</td>
                          <td style={{ padding: '8px', textAlign: 'right', color: '#374151' }}>{t.studentBalanceAfter !== undefined ? `${t.studentBalanceAfter} ED` : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ color: '#6b7280' }}>No debit transactions yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {eventModalOpen && selectedEvent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1400 }}>
          <div style={{ background: '#fff', padding: 18, borderRadius: 8, width: 'min(640px, 96%)', maxHeight: '80vh', overflow: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>{selectedEvent.title} — Details</h3>
              <button onClick={() => { setEventModalOpen(false); setSelectedEvent(null); setParticipantEntry(null); }} style={{ padding: '6px 10px' }}>Close</button>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ color: '#374151', fontWeight: 700 }}>{selectedEvent.type || '—'}</div>
              <div style={{ color: '#6b7280', marginTop: 6 }}>{selectedEvent.department || ''} • {selectedEvent.eventDate ? new Date(selectedEvent.eventDate).toLocaleString() : 'TBD'}</div>
              <div style={{ marginTop: 8 }}><strong>Reward:</strong> {(typeof selectedEvent.rewardCoins === 'number') ? `${selectedEvent.rewardCoins} EduCoins` : '—'}</div>
            </div>

            <div style={{ marginTop: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
              <button
                onClick={doCheckIn}
                disabled={!checkInEnabled || (participantEntry && participantEntry.checkedInAt) || checkInSubmitting}
                style={{ padding: '10px 14px', borderRadius: 8, background: checkInEnabled && !(participantEntry && participantEntry.checkedInAt) && !checkInSubmitting ? '#10b981' : '#f3f4f6', color: checkInEnabled && !checkInSubmitting ? '#fff' : '#666', border: 0, cursor: (checkInEnabled && !checkInSubmitting) ? 'pointer' : 'not-allowed' }}
              >
                {participantEntry && participantEntry.checkedInAt ? 'Checked In' : (checkInSubmitting ? 'Checking in…' : 'Check In')}
              </button>

              {/* show reason/message when check-in disabled and student not checked in */}
              {!checkInEnabled && !(participantEntry && participantEntry.checkedInAt) && checkInMessage && (
                <div style={{ marginLeft: 12, color: '#6b7280', fontSize: 13 }} aria-live="polite">{checkInMessage}</div>
              )}

              {(participantEntry && participantEntry.checkedInAt) && (
                <button
                  onClick={doCheckOut}
                  disabled={!checkOutEnabled || (participantEntry && participantEntry.checkedOutAt)}
                  style={{ padding: '10px 14px', borderRadius: 8, background: checkOutEnabled ? '#2563eb' : '#f3f4f6', color: checkOutEnabled ? '#fff' : '#666', border: 0, cursor: checkOutEnabled ? 'pointer' : 'not-allowed' }}
                >
                  {participantEntry && participantEntry.checkedOutAt ? 'Checked Out' : 'Check Out'}
                </button>
              )}

              <div style={{ marginLeft: 'auto', color: '#6b7280', fontSize: 13 }}>
                {participantEntry && participantEntry.checkedInAt && <div>In: {new Date(participantEntry.checkedInAt).toLocaleString()}</div>}
                {participantEntry && participantEntry.checkedOutAt && <div>Out: {new Date(participantEntry.checkedOutAt).toLocaleString()}</div>}
                {participantEntry && participantEntry.durationMinutes != null && <div>Duration: {participantEntry.durationMinutes} min</div>}
              </div>
            </div>

            {participantEntry && participantEntry.attended === true && (
              (() => {
                if (participantEntry.eduCoinStatus === 'pending') {
                  return <div style={{ marginTop: 12, padding: 10, background: '#fff7ed', color: '#92400e', borderRadius: 8 }}>Attendance recorded. EduCoin pending teacher confirmation.</div>;
                }
                if (participantEntry.eduCoinStatus === 'confirmed') {
                  return <div style={{ marginTop: 12, padding: 10, background: '#ecfdf5', color: '#065f46', borderRadius: 8 }}>Attendance recorded. Coins awarded: {participantEntry.coinsAwarded || participantEntry.coinsPending || 0}</div>;
                }
                if (participantEntry.eduCoinStatus === 'rejected') {
                  return <div style={{ marginTop: 12, padding: 10, background: '#fff1f2', color: '#991b1b', borderRadius: 8 }}>Attendance recorded. EduCoin not approved.</div>;
                }
                return <div style={{ marginTop: 12, padding: 10, background: '#ecfdf5', color: '#065f46', borderRadius: 8 }}>Attendance recorded.</div>;
              })()
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// assign a stable, unique-ish color for a subject string using HSL hashing
function colorForSubject(subject){
  if (!subject) return '#60a5fa';
  // simple deterministic hash
  let h = 0;
  for (let i = 0; i < subject.length; i++) {
    h = (h << 5) - h + subject.charCodeAt(i);
    h |= 0; // force 32-bit int
  }
  const hue = (Math.abs(h) % 360);
  // vary saturation/lightness slightly based on hash to increase distinctness
  const sat = 60 + (Math.abs(h) % 12); // 60-71%
  const light = 48 + (Math.abs(h) % 8); // 48-55%
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

// simple semicircle SVG component
function SemiCircle({ percent = 0, label = '', color = null }){
  const pct = Math.max(0, Math.min(100, Number(percent || 0)));
  const r = 40; const cx = 50; const cy = 50;
  const sweep = Math.PI * (pct / 100); // 0..PI
  const endTheta = Math.PI - sweep;
  const x = cx + r * Math.cos(endTheta);
  const y = cy - r * Math.sin(endTheta);
  const largeArc = sweep > Math.PI ? 1 : 0;
  const path = `M ${cx - r} ${cy} A ${r} ${r} 0 ${largeArc} 1 ${x} ${y}`;

  // color may be provided by parent (subject color). Fall back to pct-based color if not.
  let strokeColor = color || null;
  if (!strokeColor) {
    strokeColor = '#dc2626'; // red
    if (pct >= 75) strokeColor = '#16a34a';
    else if (pct >= 50) strokeColor = '#d97706';
  }

  return (
    <div>
      <svg viewBox="0 0 100 60" width="120" height="72" aria-hidden>
        {/* background semicircle */}
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="#e5e7eb" strokeWidth="8" strokeLinecap="round" />
        {/* progress arc */}
        <path d={path} fill="none" stroke={strokeColor} strokeWidth="8" strokeLinecap="round" />
      </svg>
      <div style={{ marginTop: 6, fontWeight: 600 }}>{label}</div>
      <div style={{ color: strokeColor }}>{pct}%</div>
    </div>
  );
}

// Simple responsive bar chart (no external deps)
function InternalMarksBarChart({ marks = {} }){
  // marks: { subjectKey: number|{total} }
  const items = Object.keys(marks).map((k) => {
    const v = marks[k];
    const total = (v && typeof v === 'object') ? (v.total ?? null) : v;
    return { key: k, subject: String(k).replace(/_/g, ' '), total: total == null ? null : Number(total) };
  }).filter(it => it.total !== null && !Number.isNaN(it.total));

  if (items.length === 0) return <div style={{ color:'#6b7280' }}>No numeric internal marks available.</div>;

  const colors = ['#60a5fa', '#fb923c', '#34d399', '#a78bfa', '#f472b6'];

  return (
    <div style={{ width: '100%', overflowX: 'auto', position: 'relative' }}>
      {/* Internal Marks Bar Chart */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ fontSize: 14, color: '#334155', fontWeight: 600 }}>Internal Marks</div>
        <div style={{ fontSize: 13, color: '#475569' }}>Max marks: <strong style={{ color: '#0f172a' }}>50</strong></div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, padding: '12px 6px', minHeight: 220 }}>
        {items.map((it, idx) => {
          const pct = Math.max(0, Math.min(50, Number(it.total || 0))) / 50; // 0..1
          const barHeight = Math.round(pct * 160); // px
          const subjColor = colorForSubject(it.subject);
          return (
            <div key={it.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 88 }}>
              <div style={{ marginBottom: 6, fontSize: 13, fontWeight: 700 }}>{it.total}</div>
              <div style={{ width: 48, height: 160, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', background: '#f1f5f9', borderRadius: 6 }}>
                <div title={`${it.subject}: ${it.total}`} style={{ width: 40, height: barHeight, background: subjColor, borderRadius: 6, transition: 'height .25s ease' }} />
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: '#334155', textAlign: 'center', wordBreak: 'break-word' }}>{it.subject}</div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 8, fontSize: 12, color: '#6b7280' }}>Marks shown on Y-axis scale 0–50. Values above bars are totals.</div>
    </div>
  );
}

export default HomePage;


// Button component used in event cards to send an educoin request for the given event
function SendEducoinButton({ ev, student, onRequested }){
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  const doSend = async (e) => {
    e.stopPropagation();
    if (busy || !student || !ev) return;
    setBusy(true);
    setErr('');
      try {
        const payload = {
          studentId: String(student._id || student.roll || ''),
          studentName: String(student.name || ''),
          eventId: String(ev._id),
          eventName: String(ev.title || ''),
          coins: Number(ev.rewardCoins || 0),
          educoinAmount: Number(ev.rewardCoins || 0),
          teacherId: String(ev.createdBy || ev.teacherId || ''),
          requestTime: new Date().toISOString()
        };
        let res;
        const headers = { 'Content-Type': 'application/json', 'x-student-id': String(student._id || student.roll || '') };
        try {
          res = await fetch('http://localhost:5000/api/educoinRequests', { method: 'POST', headers, body: JSON.stringify(payload) });
        } catch (e) {
          res = await fetch('/api/educoinRequests', { method: 'POST', headers, body: JSON.stringify(payload) });
        }
      const js = await res.json();
      if (!res.ok) {
        const message = js && js.error ? js.error : (js && js.message ? js.message : 'Failed to send request');
        setErr(message);
        setBusy(false);
        return;
      }
      setSent(true);
      // notify parent to update participant state locally
      try { if (typeof onRequested === 'function') onRequested(js); } catch (e) {}
    } catch (err) {
      console.error('Send Educoin Request error', err);
      setErr('Network error sending request');
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <div style={{ marginTop: 8, color: '#92400e', fontSize: 13 }}>Request Sent – Waiting for Teacher Approval</div>;

  return (
    <div>
      <button onClick={doSend} disabled={busy} style={{ padding: '8px 12px', borderRadius: 8, background: '#f59e0b', color: '#fff', border: 0, cursor: busy ? 'not-allowed' : 'pointer' }}>
        {busy ? 'Sending…' : 'Send Educoin Request'}
      </button>
      {err && <div style={{ marginTop: 6, color: '#991b1b', fontSize: 13 }}>{err}</div>}
    </div>
  );
}

