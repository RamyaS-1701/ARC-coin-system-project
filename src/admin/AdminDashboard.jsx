

import React, { useState, useEffect } from "react";
import { BarChart3, Users, Briefcase, ChevronRight, Calendar, LineChart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import AdminNotifications from './AdminNotifications';

// Use same API base and canteen id as canteen page
const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);
const CANTEEN_ID = import.meta.env.VITE_CANTEEN_ID || 'can001';

export default function AdminDashboard() {
  const [adminName] = useState("Alex Johnson (Admin)");
  const [lastAction, setLastAction] = useState("");
  const [revenue, setRevenue] = useState({ stationery: 0, canteen: 0, library: 0, grandTotal: 0 });
  const [canteenAmount, setCanteenAmount] = useState(null);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [revenueError, setRevenueError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    async function fetchRevenue() {
      setRevenueLoading(true);
      setRevenueError("");
      try {
        // Fetch revenue summary for stationery and library
        const res = await fetch("/api/admin/revenue-summary");
        const data = await res.json();
        if (data.success) {
          setRevenue(data.revenue);
        } else {
          setRevenueError("Failed to fetch revenue summary");
        }
      } catch (err) {
        setRevenueError("Error fetching revenue summary");
      } finally {
        setRevenueLoading(false);
      }
    }
    // Fetch canteen wallet value (same as canteen page)
    async function fetchCanteenAmount() {
      try {
        const res = await fetch(`${API_BASE}/api/canteen/${encodeURIComponent(CANTEEN_ID)}`);
        if (!res.ok) return;
        const j = await res.json();
        if (j && j.tampered) {
          const chain = typeof j?.chainAmount === 'number' ? j.chainAmount : j?.chainAmount ?? null;
          setCanteenAmount(chain);
          return;
        }
        const amt = j?.canteen?.amount_credited ?? null;
        setCanteenAmount(amt);
      } catch (e) {
        setCanteenAmount(null);
      }
    }
    fetchRevenue();
    fetchCanteenAmount();
  }, []);

  const handleNavigation = (destination) => {
    if (destination === "Student") {
      navigate("/admin/student-management");
      setLastAction(`Navigated to Student Management`);
    } else if (destination === "Teacher") {
      // Navigate to Teacher Management when clicked
      navigate("/admin/teacher-management");
      setLastAction(`Navigated to Teacher Management`);
    } else if (destination === "Events") {
      navigate('/admin/events');
      setLastAction(`Navigated to Event Management`);
    } else if (destination === "Analytics") {
      navigate('/admin/analytics');
      setLastAction(`Navigated to Analytics Dashboard`);
    } else {
      const message = `Navigating to ${destination} Management...`;
      console.log(message);
      setLastAction(message);
    }
  };

  return (
    <div className="dashboard">
      <div className="dashboard-container">
        {/* Header */}
        <div className="header">
          <h1>Welcome to the Management Portal</h1>
          <p>Hello, {adminName}!</p>
        </div>

        {/* Revenue Summary Card */}
        <div className="revenue-summary-card">
          <div className="revenue-header">
            <BarChart3 size={36} color="#0a2d56" style={{ marginRight: 12 }} />
            <span style={{ fontWeight: 700, fontSize: '1.25rem', color: '#0a2d56' }}>Total EduCoins Collected</span>
          </div>
          {revenueLoading ? (
            <div className="revenue-loading">Loading...</div>
          ) : revenueError ? (
            <div className="revenue-error">{revenueError}</div>
          ) : (
            <div className="revenue-table">
              <div className="revenue-row"><span>Stationery</span><span style={{ fontWeight: 700 }}>{revenue.stationery}</span></div>
              <div className="revenue-row"><span>Canteen</span><span style={{ fontWeight: 700 }}>{typeof canteenAmount === 'number' ? canteenAmount : (revenue.canteen || 0)}</span></div>
              <div className="revenue-row"><span>Library</span><span style={{ fontWeight: 700 }}>{revenue.library}</span></div>
              <div className="revenue-row total"><span>Grand Total</span><span style={{ fontWeight: 800, color: '#4f46e5' }}>{(revenue.stationery || 0) + (typeof canteenAmount === 'number' ? canteenAmount : (revenue.canteen || 0)) + (revenue.library || 0)}</span></div>
            </div>
          )}
        </div>

        {/* Buttons */}
        <div className="button-grid">
          <button
            onClick={() => handleNavigation("Student")}
            className="nav-button student"
          >
            <div className="btn-content">
              <Users size={36} color="#4f46e5" />
              <span>Student Management</span>
            </div>
            <ChevronRight size={24} color="#4f46e5" />
          </button>

          <button
            onClick={() => handleNavigation("Teacher")}
            className="nav-button teacher"
          >
            <div className="btn-content">
              <Briefcase size={36} color="#16a34a" />
              <span>Teacher Management</span>
            </div>
            <ChevronRight size={24} color="#16a34a" />
          </button>

          <button
            onClick={() => handleNavigation("Events")}
            className="nav-button events"
          >
            <div className="btn-content">
              <Calendar size={36} color="#ef4444" />
              <span>Event Management</span>
            </div>
            <ChevronRight size={24} color="#ef4444" />
          </button>

          <button
            onClick={() => handleNavigation("Analytics")}
            className="nav-button analytics"
          >
            <div className="btn-content">
              <LineChart size={36} color="#0f4bcf" />
              <span>View Analytics</span>
            </div>
            <ChevronRight size={24} color="#0f4bcf" />
          </button>
        </div>

      </div>

      {/* Admin notifications panel */}
      <AdminNotifications />

      {/* Status Area */}
      {lastAction && (
        <div className="status-box">
          <strong>Last Action:</strong> {lastAction} (Check console for full log)
        </div>
      )}

      {/* Inline CSS */}
      <style>{`
        .dashboard {
          min-height: 100vh;
          background-color: #f3f4f6;
          padding: 2rem;
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .revenue-summary-card {
          background: #f5f7fa;
          border: 2px solid #e0e7ef;
          border-radius: 1rem;
          box-shadow: 0 4px 16px rgba(10,45,86,0.07);
          padding: 1.5rem 2rem 1.5rem 2rem;
          margin-bottom: 2.5rem;
          max-width: 480px;
          margin-left: auto;
          margin-right: auto;
        }
        .revenue-header {
          display: flex;
          align-items: center;
          margin-bottom: 1.2rem;
        }
        .revenue-table {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .revenue-row {
          display: flex;
          justify-content: space-between;
          font-size: 1.08rem;
          padding: 0.4rem 0.2rem;
        }
        .revenue-row.total {
          border-top: 2px solid #d1d5db;
          margin-top: 0.5rem;
          padding-top: 0.7rem;
          font-size: 1.15rem;
        }
        .revenue-loading, .revenue-error {
          text-align: center;
          color: #ef4444;
          font-weight: 600;
          padding: 0.5rem 0;
        }

        .dashboard-container {
          background: #fff;
          border-top: 8px solid #4f46e5;
          border-radius: 1rem;
          padding: 2.5rem;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
          width: 100%;
          max-width: 900px;
        }

        .header {
          text-align: center;
          margin-bottom: 2rem;
        }

        .header h1 {
          font-size: 2rem;
          color: #1f2937;
          font-weight: 800;
        }

        .header p {
          margin-top: 0.5rem;
          color: #4f46e5;
          font-size: 1.2rem;
          font-weight: 600;
        }

        .button-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1.5rem;
          margin-bottom: 2.5rem;
        }

        @media (min-width: 768px) {
          .button-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }

        @media (min-width: 1100px) {
          .button-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }

        .nav-button {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1.5rem;
          border-radius: 1rem;
          border: 2px solid transparent;
          box-shadow: 0 5px 10px rgba(0, 0, 0, 0.05);
          font-size: 1.2rem;
          font-weight: 700;
          transition: all 0.3s ease;
          cursor: pointer;
          background: #f9fafb;
        }

        .nav-button .btn-content {
          display: flex;
          align-items: center;
          gap: 1rem;
        }

        .nav-button.student {
          border-color: #c7d2fe;
          background-color: #eef2ff;
        }

        .nav-button.student:hover {
          background-color: #e0e7ff;
          box-shadow: 0 5px 15px rgba(79, 70, 229, 0.3);
        }

        .nav-button.teacher {
          border-color: #bbf7d0;
          background-color: #dcfce7;
        }

        .nav-button.teacher:hover {
          background-color: #bbf7d0;
          box-shadow: 0 5px 15px rgba(22, 163, 74, 0.3);
        }

        .nav-button.events {
          border-color: #fecaca;
          background-color: #fff1f2;
        }

        .nav-button.events:hover {
          background-color: #fee2e2;
          box-shadow: 0 5px 15px rgba(239, 68, 68, 0.3);
        }

        .nav-button.analytics {
          border-color: #bfdbfe;
          background: linear-gradient(135deg, #eff6ff, #dbeafe);
        }

        .nav-button.analytics:hover {
          background: linear-gradient(135deg, #dbeafe, #bfdbfe);
          box-shadow: 0 8px 18px rgba(15, 75, 207, 0.28);
          transform: translateY(-1px);
        }

        .status-box {
          margin-top: 2rem;
          padding: 1rem;
          background-color: #fef9c3;
          border: 1px solid #facc15;
          color: #854d0e;
          border-radius: 0.5rem;
          text-align: center;
          width: 100%;
          max-width: 900px;
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.1);
        }

        .section-header {
          margin: 1rem 0 1.25rem;
          text-align: left;
        }

        .section-header h2 {
          font-size: 1.45rem;
          font-weight: 800;
          color: #111827;
          margin: 0;
        }

        .section-header p {
          margin: 0.35rem 0 0;
          color: #6b7280;
        }

        .record-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1rem;
        }

        @media (min-width: 768px) {
          .record-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }

        @media (min-width: 1100px) {
          .record-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }

        .record-card {
          text-align: left;
          padding: 1.15rem;
          border-radius: 1rem;
          border: 1px solid #e5e7eb;
          background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
          box-shadow: 0 6px 18px rgba(15, 23, 42, 0.06);
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
        }

        .record-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 14px 24px rgba(15, 23, 42, 0.12);
          border-color: #cbd5e1;
        }

        .record-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 1rem;
        }

        .record-icon {
          width: 3rem;
          height: 3rem;
          border-radius: 0.9rem;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .record-title {
          font-size: 1.1rem;
          font-weight: 800;
          color: #111827;
          margin-bottom: 0.35rem;
        }

        .record-description {
          color: #6b7280;
          font-size: 0.95rem;
          line-height: 1.45;
        }
      `}</style>
    </div>
  );
}
