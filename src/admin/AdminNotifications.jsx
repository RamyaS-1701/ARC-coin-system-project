import React, { useEffect, useState } from 'react';

export default function AdminNotifications() {
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    // Placeholder for real-time notifications (SSE, polling, etc.)
    // For now, just an empty list
  }, []);

  if (notifications.length === 0) {
    return (
      <div style={{ padding: 16, background: '#f9fafb', borderRadius: 8, marginTop: 16 }}>
        <p style={{ margin: 0, color: '#6b7280' }}>No new notifications</p>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 16 }}>
      <h3>Notifications</h3>
      <ul>
        {notifications.map((n, i) => (
          <li key={i}>{n.message}</li>
        ))}
      </ul>
    </div>
  );
}
