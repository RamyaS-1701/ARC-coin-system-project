import React, { useEffect, useState } from "react";
import { RefreshCw, TrendingUp, Users, Coins, Wallet, Calendar } from "lucide-react";
import { useNavigate } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:5000" : `${window.location.protocol}//${window.location.hostname}:5000`);

const formatNumber = (value) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value || 0));

export default function SimpleAnalytics() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear()
  });

  const loadAnalytics = async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({
        month: String(filters.month),
        year: String(filters.year),
        department: "all",
        serviceType: "all"
      }).toString();

      const response = await fetch(`${API_BASE}/api/admin/analytics/dashboard?${query}`);
      const json = await response.json();
      if (!response.ok || !json?.success) throw new Error(json?.message || "Failed to load analytics");
      setData(json);
    } catch (err) {
      setError(err?.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [filters.month, filters.year]);

  const overview = data?.overview || data?.summaryCards || {};
  const period = data?.period || {};
  const departmentAnalysis = Array.isArray(data?.departmentAnalysis) ? data.departmentAnalysis : [];

  const metrics = [
    { label: "Total EduCoins Issued", value: overview.totalEduCoinsIssued || 0, icon: Coins, color: "blue" },
    { label: "Total Spent", value: overview.totalEduCoinsSpent || 0, icon: Wallet, color: "orange" },
    { label: "Active Students", value: overview.totalActiveStudents || 0, icon: Users, color: "green" },
    { label: "Transactions", value: overview.totalTransactionsThisMonth || 0, icon: TrendingUp, color: "purple" },
    { label: "Attendance Rewards", value: overview.totalAttendanceRewardsGiven || 0, icon: Calendar, color: "pink" }
  ];

  const monthlyData = period.monthlySeries || [];
  const serviceTotals = period.serviceTotals || {};

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>📊 Analytics Dashboard</h1>
            <p style={styles.subtitle}>Real-time insights for your EduCoin system</p>
          </div>
          <button style={styles.refreshBtn} onClick={loadAnalytics} disabled={loading}>
            <RefreshCw size={16} style={{ marginRight: "6px" }} />
            Refresh
          </button>
        </div>

        {/* Filters */}
        <div style={styles.filterBox}>
          <label style={styles.filterLabel}>
            Month:
            <select
              value={filters.month}
              onChange={(e) => setFilters((prev) => ({ ...prev, month: Number(e.target.value) }))}
              style={styles.select}
            >
              {["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((m, i) => (
                <option key={i + 1} value={i + 1}>{m}</option>
              ))}
            </select>
          </label>
          <label style={styles.filterLabel}>
            Year:
            <select
              value={filters.year}
              onChange={(e) => setFilters((prev) => ({ ...prev, year: Number(e.target.value) }))}
              style={styles.select}
            >
              {[2026, 2025, 2024, 2023, 2022, 2021].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Loading/Error */}
        {loading && <div style={styles.status}>Loading analytics...</div>}
        {!loading && error && <div style={{ ...styles.status, color: "#d32f2f" }}>⚠️ {error}</div>}

        {!loading && !error && data && (
          <>
            {/* Metrics Grid */}
            <div style={styles.metricsGrid}>
              {metrics.map((metric, idx) => {
                const Icon = metric.icon;
                const colorMap = { blue: "#0d63f3", orange: "#ff9800", green: "#4caf50", purple: "#9c27b0", pink: "#e91e63" };
                return (
                  <div key={idx} style={{ ...styles.metricCard, borderTop: `4px solid ${colorMap[metric.color]}` }}>
                    <div style={styles.metricTop}>
                      <Icon size={24} color={colorMap[metric.color]} />
                      <h3 style={styles.metricLabel}>{metric.label}</h3>
                    </div>
                    <div style={styles.metricValue}>{formatNumber(metric.value)}</div>
                  </div>
                );
              })}
            </div>

            {/* Service Summary */}
            <div style={styles.section}>
              <h2 style={styles.sectionTitle}>Service Breakdown</h2>
              <div style={styles.summaryGrid}>
                {[
                  { label: "Canteen", value: serviceTotals.canteen || 0 },
                  { label: "Library", value: serviceTotals.library || 0 },
                  { label: "Stationery", value: serviceTotals.stationery || serviceTotals.stationary || 0 }
                ].map((item, idx) => (
                  <div key={idx} style={styles.summaryCard}>
                    <p style={styles.summaryLabel}>{item.label}</p>
                    <p style={styles.summaryValue}>{formatNumber(item.value)} ED</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Monthly Trend */}
            <div style={styles.section}>
              <h2 style={styles.sectionTitle}>Last 6 Months Trend</h2>
              <div style={styles.trendGrid}>
                {monthlyData.map((month, idx) => (
                  <div key={idx} style={styles.trendCard}>
                    <p style={styles.trendLabel}>{month.label}</p>
                    <div style={styles.trendMetric}>
                      <span>Spending: <strong>{formatNumber(month.spending || 0)}</strong></span>
                      <span>Transactions: <strong>{month.transactions || 0}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Department Analysis */}
            {departmentAnalysis.length > 0 && (
              <div style={styles.section}>
                <h2 style={styles.sectionTitle}>Departments Overview</h2>
                <div style={styles.tableContainer}>
                  <table style={styles.table}>
                    <thead>
                      <tr style={styles.tableHeader}>
                        <th style={styles.tableCell}>Department</th>
                        <th style={styles.tableCell}>Active Students</th>
                        <th style={styles.tableCell}>EduCoins Used</th>
                        <th style={styles.tableCell}>Avg Attendance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {departmentAnalysis.slice(0, 8).map((dept, idx) => (
                        <tr key={idx} style={styles.tableRow}>
                          <td style={styles.tableCell}>{dept.department}</td>
                          <td style={styles.tableCell}>{dept.activeStudents || 0}</td>
                          <td style={styles.tableCell}>{formatNumber(dept.eduCoinsUsed || 0)}</td>
                          <td style={styles.tableCell}>{dept.averageAttendance || 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f5f7fa",
    padding: "20px",
    fontFamily: "'Poppins', 'Inter', sans-serif"
  },
  container: {
    maxWidth: "1200px",
    margin: "0 auto"
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "linear-gradient(125deg, #0a4fcc, #0f6de8)",
    color: "#fff",
    padding: "24px",
    borderRadius: "12px",
    marginBottom: "20px",
    boxShadow: "0 8px 20px rgba(13, 99, 243, 0.2)"
  },
  title: {
    margin: "0 0 8px 0",
    fontSize: "28px",
    fontWeight: "800"
  },
  subtitle: {
    margin: "0",
    opacity: "0.9",
    fontSize: "14px"
  },
  refreshBtn: {
    background: "rgba(255, 255, 255, 0.2)",
    border: "1px solid rgba(255, 255, 255, 0.3)",
    color: "#fff",
    padding: "10px 16px",
    borderRadius: "8px",
    cursor: "pointer",
    fontWeight: "600",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "14px",
    transition: "all 0.3s ease"
  },
  filterBox: {
    background: "#fff",
    padding: "16px",
    borderRadius: "12px",
    marginBottom: "20px",
    display: "flex",
    gap: "16px",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)"
  },
  filterLabel: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "14px",
    fontWeight: "600",
    color: "#333"
  },
  select: {
    padding: "8px 12px",
    border: "1px solid #ccc",
    borderRadius: "6px",
    fontSize: "14px",
    background: "#f9f9f9",
    cursor: "pointer"
  },
  status: {
    background: "#fff",
    padding: "20px",
    borderRadius: "12px",
    textAlign: "center",
    color: "#0d63f3",
    fontWeight: "600",
    marginBottom: "20px"
  },
  metricsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "16px",
    marginBottom: "24px"
  },
  metricCard: {
    background: "#fff",
    padding: "20px",
    borderRadius: "12px",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)",
    transition: "transform 0.2s ease"
  },
  metricTop: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "12px"
  },
  metricLabel: {
    margin: "0",
    fontSize: "13px",
    color: "#666",
    fontWeight: "600"
  },
  metricValue: {
    fontSize: "28px",
    fontWeight: "800",
    color: "#0d63f3",
    margin: "0"
  },
  section: {
    background: "#fff",
    padding: "20px",
    borderRadius: "12px",
    marginBottom: "20px",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)"
  },
  sectionTitle: {
    margin: "0 0 16px 0",
    fontSize: "16px",
    fontWeight: "700",
    color: "#0d63f3"
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "12px"
  },
  summaryCard: {
    background: "#f9fbff",
    padding: "16px",
    borderRadius: "8px",
    border: "1px solid #e0e8f2",
    textAlign: "center"
  },
  summaryLabel: {
    margin: "0 0 8px 0",
    fontSize: "13px",
    color: "#666",
    fontWeight: "600"
  },
  summaryValue: {
    margin: "0",
    fontSize: "20px",
    fontWeight: "800",
    color: "#0d63f3"
  },
  trendGrid: {
    display: "flex",
    gap: "12px",
    overflowX: "auto",
    paddingBottom: "8px",
    scrollBehavior: "smooth"
  },
  trendCard: {
    background: "#f9fbff",
    padding: "14px",
    borderRadius: "8px",
    border: "1px solid #e0e8f2",
    minWidth: "160px",
    flex: "0 0 160px"
  },
  trendLabel: {
    margin: "0 0 10px 0",
    fontSize: "13px",
    fontWeight: "600",
    color: "#333"
  },
  trendMetric: {
    display: "grid",
    gap: "6px",
    fontSize: "12px",
    color: "#666"
  },
  tableContainer: {
    overflowX: "auto"
  },
  table: {
    width: "100%",
    borderCollapse: "collapse"
  },
  tableHeader: {
    background: "#f0f4f9",
    borderBottom: "2px solid #d0d8e2"
  },
  tableRow: {
    borderBottom: "1px solid #e8eef7",
    transition: "background 0.2s ease"
  },
  tableCell: {
    padding: "12px 16px",
    fontSize: "13px",
    textAlign: "left",
    color: "#333"
  }
};
