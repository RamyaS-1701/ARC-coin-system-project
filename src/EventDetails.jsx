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
        const data = await res.json();
        if (data && data.success) {
          setEvent(data.event);
        }
      } catch (err) {
        console.error('Failed to load event', err);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchEvent();
  }, [id]);

  if (loading) return <div style={{ padding: 20 }}>Loading event details...</div>;
  if (!event) return <div style={{ padding: 20 }}>Event not found</div>;

  return (
    <div style={{ padding: 20, maxWidth: 800, margin: '0 auto' }}>
      <button onClick={() => navigate(-1)} style={{ marginBottom: 16 }}>← Back</button>
      <h1>{event.title}</h1>
      <div style={{ marginTop: 16 }}>
        <p><strong>Type:</strong> {event.type || '—'}</p>
        <p><strong>Department:</strong> {event.department || '—'}</p>
        <p><strong>Date:</strong> {event.eventDate ? new Date(event.eventDate).toLocaleString() : 'TBD'}</p>
        <p><strong>Status:</strong> {event.status || '—'}</p>
        <p><strong>Reward:</strong> {event.rewardCoins || 0} EduCoins</p>
        <p><strong>Description:</strong> {event.description || '—'}</p>
      </div>
    </div>
  );
}
