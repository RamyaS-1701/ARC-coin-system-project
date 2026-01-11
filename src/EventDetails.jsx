
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');
        const res = await fetch(`${API_BASE}/api/events/${id}`);
        if (!res.ok) {
          setEvent(null);
          setLoading(false);
          return;
        }
        const data = await res.json();
        if (data && data.success) {
          setEvent(data.event);
        } else {
          setEvent(null);
        }
      } catch (err) {
        console.error('Failed to load event', err);
        setEvent(null);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchEvent();
  }, [id]);

  if (loading) return <div style={{ padding: 20 }}>Loading event details...</div>;
  if (!event) return <div style={{ padding: 20, color: '#991b1b', fontWeight: 600, fontSize: 18 }}>Event not found or has been deleted.</div>;

  // Organizer profile mockup (replace with real data if available)
  const organizer = {
    name: event.createdBy || 'Unknown Organizer',
    profileUrl: event.organizerProfileUrl || '', // Add this field to event if available
    email: event.organizerEmail || '',
    role: event.organizerRole || 'Faculty/Staff',
  };

  return (
    <div style={{ padding: 0, maxWidth: 700, margin: '32px auto', background: '#fff', borderRadius: 16, boxShadow: '0 4px 32px #0001', overflow: 'hidden' }}>
      {/* Event Poster */}
      {event.posterUrl && (
        <div style={{ width: '100%', height: 260, background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <img src={event.posterUrl} alt="Event Poster" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      )}
      <div style={{ padding: 32 }}>
        {/* Event Title */}
        <h1 style={{ fontSize: 32, fontWeight: 700, marginBottom: 8, color: '#1e293b' }}>{event.title}</h1>
        {/* Organizer Section */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, margin: '18px 0 28px' }}>
          {organizer.profileUrl ? (
            <img src={organizer.profileUrl} alt={organizer.name} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '2px solid #e5e7eb' }} />
          ) : (
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#e0e7ef', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, color: '#64748b', fontWeight: 700 }}>
              {organizer.name[0]}
            </div>
          )}
          <div>
            <div style={{ fontWeight: 600, fontSize: 18 }}>{organizer.name}</div>
            <div style={{ fontSize: 14, color: '#64748b' }}>{organizer.role}</div>
            {organizer.email && <div style={{ fontSize: 13, color: '#64748b' }}>{organizer.email}</div>}
          </div>
        </div>
        {/* Event Info Section */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 13, color: '#64748b' }}>Date</div>
              <div style={{ fontWeight: 500, fontSize: 16 }}>{event.eventDate ? new Date(event.eventDate).toLocaleDateString() : 'TBD'}</div>
            </div>
            <div>
              <div style={{ fontSize: 13, color: '#64748b' }}>Time</div>
              <div style={{ fontWeight: 500, fontSize: 16 }}>{event.startTime && event.endTime ? `${event.startTime} - ${event.endTime}` : 'Not specified'}</div>
            </div>
            <div>
              <div style={{ fontSize: 13, color: '#64748b' }}>Venue</div>
              <div style={{ fontWeight: 500, fontSize: 16 }}>{event.venue || event.venueLocation || 'Not provided'}</div>
            </div>
            <div>
              <div style={{ fontSize: 13, color: '#64748b' }}>Reward</div>
              <div style={{ fontWeight: 500, fontSize: 16 }}>{event.rewardCoins || 0} EduCoins</div>
            </div>
          </div>
          <div style={{ fontSize: 15, color: '#334155', marginTop: 18, lineHeight: 1.7 }}>
            {event.description || 'No description provided.'}
          </div>
        </div>
        {/* Back Button */}
        <button onClick={() => navigate(-1)} style={{ marginTop: 8, padding: '8px 18px', background: '#6366f1', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 15, cursor: 'pointer' }}>← Back</button>
      </div>
    </div>
  );
}
