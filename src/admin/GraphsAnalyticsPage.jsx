import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  PieChart,
  LineChart,
  Building2,
  Download,
  FileSpreadsheet,
  Printer,
  Bell,
  BadgeCheck,
  ReceiptText,
  CalendarRange,
  Filter,
  RefreshCw,
  Coins,
  Wallet,
  Users,
  TrendingUp
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:5000" : `${window.location.protocol}//${window.location.hostname}:5000`);

const formatNumber = (value) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value || 0));
const formatSignedPercent = (value) => {
  const num = Number(value || 0);
  return `${num > 0 ? "+" : ""}${num.toFixed(1)}%`;
};

const normalizeAnalyticsResponse = (json, monthOptions, yearOptions, defaultServiceTypes) => {
  const overview = json?.overview || json?.summaryCards || {};
  const period = json?.period || {};
  const serviceTotals = period.serviceTotals || {};
  const monthlySeries = Array.isArray(period.monthlySeries) ? period.monthlySeries : [];
  const departmentAnalysis = Array.isArray(json?.departmentAnalysis) ? json.departmentAnalysis : [];
  const studentLeaderboard = Array.isArray(json?.studentLeaderboard) ? json.studentLeaderboard : [];
  const parentRechargeSummary = json?.parentRechargeSummary || {};

  const departmentOptions = Array.from(new Set(departmentAnalysis.map((item) => item.department).filter(Boolean)));
  const normalizedDepartmentOptions = departmentOptions.length > 0 ? ["all", ...departmentOptions] : ["all"];

  const monthlyTransactionBar = monthlySeries.map((item) => ({
    label: item.label,
    canteen: Number(item.spending || 0),
    library: 0,
    stationery: 0,
    total: Number(item.spending || 0)
  }));

  const eduCoinUsagePie = [
    { name: "Canteen", value: Number(serviceTotals.canteen || 0) },
    { name: "Library", value: Number(serviceTotals.library || 0) },
    { name: "Stationery", value: Number(serviceTotals.stationery || serviceTotals.stationary || 0) },
    { name: "Parent Recharge", value: Number(parentRechargeSummary.totalEduCoinsAdded || 0) }
  ];

  const departmentWiseUsage = departmentAnalysis
    .map((item) => ({ name: item.department, value: Number(item.eduCoinsUsed || 0) }))
    .sort((a, b) => b.value - a.value);

  const maxAttendance = Math.max(1, ...monthlySeries.map((item) => Number(item.attendanceRewards || 0)));
  const attendanceImprovementLine = monthlySeries.map((item) => ({
    label: item.label,
    percent: Math.round((Number(item.attendanceRewards || 0) / maxAttendance) * 100)
  }));

  const topStudentsLeaderboard = studentLeaderboard.map((item) => ({
    name: item.name,
    roll: item.roll,
    department: item.dept,
    score: Number(item.currentCoins || 0)
  }));

  const recentActivityFromSeries = monthlySeries.slice(-4).map((item) => ({
    date: item.label,
    studentRoll: item.label,
    amount: Number(item.transactions || 0),
    detail: `Spending ${formatNumber(item.spending || 0)} ED`
  }));

  const detailedSections = {
    overviewSummary: {
      service: "Overview Summary",
      transactionCount: Number(overview.totalTransactionsThisMonth || 0),
      totalAmountSpent: Number(overview.totalEduCoinsIssued || 0),
      monthlyComparison: {
        currentMonth: Number(overview.totalEduCoinsIssued || 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: []
    },
    canteenTransactions: {
      service: "Canteen Usage",
      transactionCount: Number(period.transactions || 0),
      totalAmountSpent: Number(serviceTotals.canteen || 0),
      monthlyComparison: {
        currentMonth: Number(serviceTotals.canteen || 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: recentActivityFromSeries
    },
    libraryTransactions: {
      service: "Library Usage",
      transactionCount: Number(period.transactions || 0),
      totalAmountSpent: Number(serviceTotals.library || 0),
      monthlyComparison: {
        currentMonth: Number(serviceTotals.library || 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: recentActivityFromSeries
    },
    stationeryTransactions: {
      service: "Stationery Usage",
      transactionCount: Number(period.transactions || 0),
      totalAmountSpent: Number(serviceTotals.stationery || serviceTotals.stationary || 0),
      monthlyComparison: {
        currentMonth: Number(serviceTotals.stationery || serviceTotals.stationary || 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: recentActivityFromSeries
    },
    departmentAnalysis: {
      service: "Department Analysis",
      transactionCount: departmentAnalysis.length,
      totalAmountSpent: departmentWiseUsage.reduce((sum, item) => sum + Number(item.value || 0), 0),
      monthlyComparison: {
        currentMonth: departmentWiseUsage.reduce((sum, item) => sum + Number(item.value || 0), 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: departmentAnalysis.slice(0, 4).map((item) => ({
        date: new Date().toISOString(),
        studentRoll: item.department,
        amount: Number(item.eduCoinsUsed || 0),
        detail: `Average attendance ${Number(item.averageAttendance || 0)}`
      }))
    },
    studentLeaderboard: {
      service: "Top Students",
      transactionCount: studentLeaderboard.length,
      totalAmountSpent: topStudentsLeaderboard.reduce((sum, item) => sum + Number(item.score || 0), 0),
      monthlyComparison: {
        currentMonth: topStudentsLeaderboard.reduce((sum, item) => sum + Number(item.score || 0), 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: studentLeaderboard.slice(0, 4).map((item) => ({
        date: new Date().toISOString(),
        studentRoll: item.roll,
        amount: Number(item.currentCoins || 0),
        detail: item.name || "Student"
      }))
    },
    parentRechargeSummary: {
      service: "Parent Recharge Summary",
      transactionCount: Number(parentRechargeSummary.totalDeposits || 0),
      totalAmountSpent: Number(parentRechargeSummary.totalEduCoinsAdded || 0),
      monthlyComparison: {
        currentMonth: Number(parentRechargeSummary.totalEduCoinsAdded || 0),
        previousMonth: 0,
        changePct: 0
      },
      recentActivity: []
    }
  };

  return {
    ...json,
    summaryCards: overview,
    charts: {
      monthlyTransactionBar,
      eduCoinUsagePie,
      departmentWiseUsage,
      attendanceImprovementLine,
      topStudentsLeaderboard
    },
    detailedSections,
    pendingRewardsCount: Number(parentRechargeSummary.pendingRechargeCount || json?.pendingRewardsCount || 0),
    filters: {
      ...(json?.filters || {}),
      options: {
        months: monthOptions,
        years: yearOptions,
        departments: normalizedDepartmentOptions,
        serviceTypes: defaultServiceTypes
      }
    }
  };
};

function MiniBarChart({ data = [] }) {
  const max = Math.max(1, ...data.map((item) => Number(item.total || 0)));
  return (
    <div className="chart-bars">
      {data.map((item) => (
        <div className="chart-bar-col" key={item.label}>
          <div className="chart-bar-stack" title={`${item.label}: ${formatNumber(item.total)} ED`}>
            <div className="seg canteen" style={{ height: `${(Number(item.canteen || 0) / max) * 100}%` }} />
            <div className="seg library" style={{ height: `${(Number(item.library || 0) / max) * 100}%` }} />
            <div className="seg stationery" style={{ height: `${(Number(item.stationery || 0) / max) * 100}%` }} />
          </div>
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

function PieUsageChart({ data = [] }) {
  const colors = ["#0d63f3", "#06b6d4", "#14b8a6", "#4f46e5", "#94a3b8"];
  const total = data.reduce((sum, d) => sum + Number(d.value || 0), 0) || 1;
  let currentDeg = 0;
  const stops = data
    .map((slice, idx) => {
      const share = (Number(slice.value || 0) / total) * 360;
      const from = currentDeg;
      const to = currentDeg + share;
      currentDeg = to;
      return `${colors[idx % colors.length]} ${from}deg ${to}deg`;
    })
    .join(", ");

  return (
    <div className="pie-wrap">
      <div className="pie" style={{ background: `conic-gradient(${stops})` }} />
      <div className="legend">
        {data.map((slice, idx) => (
          <div className="legend-row" key={slice.name}>
            <span className="dot" style={{ backgroundColor: colors[idx % colors.length] }} />
            <span>{slice.name}</span>
            <strong>{formatNumber(slice.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function DepartmentUsageGraph({ data = [] }) {
  const max = Math.max(1, ...data.map((d) => Number(d.value || 0)));
  return (
    <div className="horizontal-bars">
      {data.map((row) => (
        <div key={row.name} className="horizontal-row">
          <span>{row.name}</span>
          <div className="line-bg">
            <div className="line-fill" style={{ width: `${(Number(row.value || 0) / max) * 100}%` }} />
          </div>
          <strong>{formatNumber(row.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function AttendanceLineChart({ data = [] }) {
  const width = 560;
  const height = 220;
  const pad = 24;
  const xGap = data.length > 1 ? (width - pad * 2) / (data.length - 1) : 0;
  const points = data.map((d, i) => {
    const x = pad + i * xGap;
    const y = height - pad - (Number(d.percent || 0) / 100) * (height - pad * 2);
    return { x, y, label: d.label, value: Number(d.percent || 0) };
  });

  return (
    <div className="line-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="line-svg" role="img" aria-label="Attendance improvement">
        <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} stroke="#d6deea" />
        <line x1={pad} x2={pad} y1={pad} y2={height - pad} stroke="#d6deea" />
        <polyline
          points={points.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke="#0d63f3"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((p) => (
          <circle key={p.label} cx={p.x} cy={p.y} r="4" fill="#0d63f3" />
        ))}
      </svg>
      <div className="line-labels">
        {points.map((p) => (
          <div key={p.label}>
            <span>{p.label}</span>
            <strong>{p.value}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function LeaderboardChart({ data = [] }) {
  const max = Math.max(1, ...data.map((d) => Number(d.score || 0)));
  return (
    <div className="leaderboard">
      {data.map((row, idx) => (
        <div className="leader-row" key={`${row.roll}-${idx}`}>
          <div className="leader-meta">
            <span className="rank">#{idx + 1}</span>
            <div>
              <p>{row.name}</p>
              <small>{row.department}</small>
            </div>
          </div>
          <div className="leader-bar-bg">
            <div className="leader-bar-fill" style={{ width: `${(Number(row.score || 0) / max) * 100}%` }} />
          </div>
          <strong>{formatNumber(row.score)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function GraphsAnalyticsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    department: "all",
    serviceType: "all"
  });
  const [data, setData] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const monthOptions = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];

  const yearOptions = Array.from({ length: 6 }).map((_, idx) => new Date().getFullYear() - idx);
  const defaultDepartments = ['all'];
  const defaultServiceTypes = ['all', 'canteen', 'library', 'stationery', 'event-reward', 'attendance', 'parent-recharge'];


  const loadAnalytics = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }

    const query = new URLSearchParams({
      month: String(filters.month),
      year: String(filters.year),
      department: filters.department,
      serviceType: filters.serviceType
    }).toString();

    try {
      const response = await fetch(`${API_BASE}/api/admin/analytics/dashboard?${query}`);
      const json = await response.json();
      if (!response.ok || !json?.success) {
        throw new Error(json?.message || "Failed to load analytics dashboard");
      }
      setData(normalizeAnalyticsResponse(json, monthOptions, yearOptions, defaultServiceTypes));
    } catch (err) {
      setError(err?.message || "Failed to load analytics dashboard");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
    const timer = setInterval(() => {
      loadAnalytics({ silent: true });
    }, 30000);
    return () => clearInterval(timer);
  }, [filters.month, filters.year, filters.department, filters.serviceType]);

  const summaryCards = useMemo(() => {
    const cards = data?.summaryCards || data?.overview || {};
    return [
      { title: "Total EduCoins Issued", value: cards.totalEduCoinsIssued, icon: Coins, tone: "issued" },
      { title: "Total EduCoins Spent", value: cards.totalEduCoinsSpent, icon: Wallet, tone: "spent" },
      { title: "Total Active Students", value: cards.totalActiveStudents, icon: Users, tone: "active" },
      { title: "Total Transactions This Month", value: cards.totalTransactionsThisMonth, icon: TrendingUp, tone: "tx" },
      { title: "Total Attendance Rewards Given", value: cards.totalAttendanceRewardsGiven, icon: CalendarRange, tone: "reward" }
    ];
  }, [data]);

  const downloadFile = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    if (!data) return;
    const sections = data.detailedSections || {};
    const rows = [
      ["Section", "Transactions", "Total Amount", "Current Month", "Previous Month", "Change %"],
      ...Object.values(sections).map((section) => [
        section.service,
        section.transactionCount,
        section.totalAmountSpent,
        section.monthlyComparison?.currentMonth || 0,
        section.monthlyComparison?.previousMonth || 0,
        section.monthlyComparison?.changePct || 0
      ])
    ];
    const csv = rows.map((line) => line.join(",")).join("\n");
    downloadFile(`educoin-analytics-${filters.year}-${filters.month}.csv`, csv, "text/csv;charset=utf-8;");
  };

  const handleDownloadPdf = async () => {
    if (!data) return;
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF();
    pdf.setFontSize(16);
    pdf.text("EduCoin Analytics Dashboard", 12, 18);
    pdf.setFontSize(10);
    pdf.text(`Generated: ${new Date().toLocaleString()}`, 12, 25);
    pdf.text(`Filters: Month ${filters.month}, Year ${filters.year}, Department ${filters.department}, Service ${filters.serviceType}`, 12, 31);

    let y = 42;
    summaryCards.forEach((card) => {
      pdf.text(`${card.title}: ${formatNumber(card.value)}`, 12, y);
      y += 7;
    });

    y += 3;
    const sections = data.detailedSections || {};
    Object.values(sections).forEach((section) => {
      if (y > 270) {
        pdf.addPage();
        y = 20;
      }
      pdf.setFontSize(11);
      pdf.text(section.service, 12, y);
      y += 6;
      pdf.setFontSize(9);
      pdf.text(`Transactions: ${section.transactionCount}  |  Amount: ${formatNumber(section.totalAmountSpent)}  |  Change: ${formatSignedPercent(section.monthlyComparison?.changePct || 0)}`, 14, y);
      y += 8;
    });

    pdf.save(`educoin-analytics-${filters.year}-${filters.month}.pdf`);
  };

  const handleGenerateMonthlyReport = () => {
    if (!data) return;
    const report = {
      generatedAt: new Date().toISOString(),
      filters,
      summaryCards: data.summaryCards,
      detailedSections: data.detailedSections,
      charts: data.charts,
      pendingRewardsCount: data.pendingRewardsCount
    };
    downloadFile(`monthly-report-${filters.year}-${filters.month}.json`, JSON.stringify(report, null, 2), "application/json");
  };

  const handleSendNotification = async () => {
    setActionBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/admin/analytics/send-notification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "EduCoin monthly analytics update",
          filters
        })
      });
      const json = await response.json();
      if (!response.ok || !json?.success) throw new Error(json?.message || "Failed to send notification");
      window.alert(json.message || "Notification sent successfully");
    } catch (err) {
      window.alert(err?.message || "Notification failed");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="analytics-page">
      <div className="analytics-container">
        <header className="hero">
          <div>
            <h1>EduCoin Analytics Dashboard</h1>
            <p>Real-time insights for transactions, rewards, attendance performance, and operational usage.</p>
          </div>
          <button className="reload-btn" onClick={() => loadAnalytics()}>
            <RefreshCw size={16} />
            Refresh Data
          </button>
        </header>

        <section className="toolbar card">
          <div className="toolbar-title">
            <Filter size={18} />
            <h2>Analytics Filters</h2>
          </div>
          <div className="filters-grid">
            <label>
              Month
              <select value={filters.month} onChange={(e) => setFilters((prev) => ({ ...prev, month: Number(e.target.value) }))}>
                {monthOptions.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </label>
            <label>
              Year
              <select value={filters.year} onChange={(e) => setFilters((prev) => ({ ...prev, year: Number(e.target.value) }))}>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
            <label>
              Department
              <select value={filters.department} onChange={(e) => setFilters((prev) => ({ ...prev, department: e.target.value }))}>
                {(data?.filters?.options?.departments || defaultDepartments).map((dep) => (
                  <option key={dep} value={dep}>{dep === "all" ? "All Departments" : dep}</option>
                ))}
              </select>
            </label>
            <label>
              Service Type
              <select value={filters.serviceType} onChange={(e) => setFilters((prev) => ({ ...prev, serviceType: e.target.value }))}>
                {(data?.filters?.options?.serviceTypes || defaultServiceTypes).map((service) => (
                  <option key={service} value={service}>{service === "all" ? "All Services" : service}</option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {loading ? <div className="state-box">Loading analytics dashboard...</div> : null}
        {!loading && error ? <div className="state-box error">{error}</div> : null}
        {!loading && !error && data && Object.values(data?.summaryCards || {}).every(v => v === 0) ? (
          <div className="state-box info">
            <p>📊 No transactions or rewards data found for the selected period ({monthOptions.find(m => m.value === filters.month)?.label} {filters.year}, {filters.department === 'all' ? 'All Departments' : filters.department}, {filters.serviceType === 'all' ? 'All Services' : filters.serviceType}).</p>
            <p style={{ fontSize: '0.9rem', marginTop: '0.5rem', opacity: 0.85 }}>Try adjusting your filters or check if there are any transactions in the system.</p>
          </div>
        ) : null}

        {!loading && !error && data ? (
          <>
            <section className="summary-grid">
              {summaryCards.map((card) => {
                const Icon = card.icon;
                return (
                  <article className={`summary-card ${card.tone}`} key={card.title}>
                    <div>
                      <p>{card.title}</p>
                      <h3>{formatNumber(card.value)}</h3>
                    </div>
                    <div className="icon-wrap">
                      <Icon size={24} />
                    </div>
                  </article>
                );
              })}
            </section>

            <section className="actions card">
              <div className="toolbar-title">
                <ReceiptText size={18} />
                <h2>Actions and Exports</h2>
              </div>
              <div className="actions-grid">
                <button onClick={handleDownloadPdf}><Download size={16} /> Download PDF Report</button>
                <button onClick={handleExportExcel}><FileSpreadsheet size={16} /> Export Excel Sheet</button>
                <button onClick={() => window.print()}><Printer size={16} /> Print Monthly Summary</button>
                <button onClick={handleGenerateMonthlyReport}><BarChart3 size={16} /> Generate Monthly Report</button>
                <button disabled={actionBusy} onClick={handleSendNotification}><Bell size={16} /> Send Notification</button>
                <button onClick={() => navigate("/admin/events")}><BadgeCheck size={16} /> Approve Pending Rewards ({data.pendingRewardsCount || 0})</button>
                <button onClick={() => navigate("/admin/transactions/students")}><ReceiptText size={16} /> View Full Transaction History</button>
              </div>
            </section>

            <section className="charts-grid">
              <article className="card chart-card">
                <div className="chart-head"><BarChart3 size={18} /><h3>Monthly Transaction Bar Chart</h3></div>
                <MiniBarChart data={data?.charts?.monthlyTransactionBar || []} />
              </article>
              <article className="card chart-card">
                <div className="chart-head"><PieChart size={18} /><h3>EduCoin Usage Pie Chart</h3></div>
                <PieUsageChart data={data?.charts?.eduCoinUsagePie || []} />
              </article>
              <article className="card chart-card">
                <div className="chart-head"><Building2 size={18} /><h3>Department-wise Usage Graph</h3></div>
                <DepartmentUsageGraph data={data?.charts?.departmentWiseUsage || []} />
              </article>
              <article className="card chart-card">
                <div className="chart-head"><LineChart size={18} /><h3>Attendance Improvement Line Chart</h3></div>
                <AttendanceLineChart data={data?.charts?.attendanceImprovementLine || []} />
              </article>
              <article className="card chart-card">
                <div className="chart-head"><Users size={18} /><h3>Top Students Leaderboard Chart</h3></div>
                <LeaderboardChart data={data?.charts?.topStudentsLeaderboard || []} />
              </article>
            </section>

            <section className="details-grid">
              {Object.values(data?.detailedSections || {}).map((section) => (
                <article className="card detail-card" key={section.service}>
                  <h3>{section.service}</h3>
                  <div className="detail-metrics">
                    <p>Transaction Count: <strong>{formatNumber(section.transactionCount)}</strong></p>
                    <p>Total Amount Spent: <strong>{formatNumber(section.totalAmountSpent)} ED</strong></p>
                    <p>Monthly Comparison: <strong>{formatSignedPercent(section.monthlyComparison?.changePct || 0)}</strong></p>
                  </div>
                  <div>
                    <h4>Recent Activity</h4>
                    <ul>
                      {(section.recentActivity || []).slice(0, 4).map((activity, idx) => (
                        <li key={`${section.service}-${idx}`}>
                          <span>{new Date(activity.date).toLocaleDateString()}</span>
                          <span>{activity.studentRoll || "-"}</span>
                          <span>{formatNumber(activity.amount)} ED</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </section>
          </>
        ) : null}
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');

        .analytics-page {
          min-height: 100vh;
          background: #f5f7fa;
          font-family: 'Poppins', 'Inter', sans-serif;
          padding: 1.25rem;
        }

        .analytics-container {
          max-width: 1280px;
          margin: 0 auto;
          display: grid;
          gap: 1rem;
        }

        .hero {
          background: linear-gradient(125deg, #0a4fcc, #0f6de8 56%, #38bdf8);
          color: #fff;
          border-radius: 18px;
          padding: 1.3rem 1.4rem;
          box-shadow: 0 18px 36px rgba(13, 99, 243, 0.26);
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
        }

        .hero h1 {
          margin: 0;
          font-size: 1.6rem;
          font-weight: 800;
        }

        .hero p {
          margin: 0.3rem 0 0;
          opacity: 0.9;
          max-width: 760px;
        }

        .reload-btn {
          border: 1px solid rgba(255, 255, 255, 0.4);
          background: rgba(255, 255, 255, 0.15);
          color: #fff;
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.65rem 0.95rem;
          border-radius: 12px;
          font-weight: 600;
          cursor: pointer;
        }

        .reload-btn:hover {
          background: rgba(255, 255, 255, 0.28);
        }

        .card {
          background: #fff;
          border-radius: 16px;
          box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
          border: 1px solid #e4e9f2;
          padding: 1rem;
        }

        .toolbar-title {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          margin-bottom: 0.8rem;
          color: #133563;
        }

        .toolbar-title h2 {
          margin: 0;
          font-size: 1.05rem;
        }

        .filters-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.8rem;
        }

        .filters-grid label {
          display: grid;
          gap: 0.35rem;
          color: #3c4f6a;
          font-size: 0.87rem;
          font-weight: 500;
        }

        .filters-grid select {
          border: 1px solid #cdd8ea;
          border-radius: 10px;
          padding: 0.55rem 0.65rem;
          font-family: inherit;
          background: #f9fbff;
        }

        .summary-grid {
          display: grid;
          gap: 0.75rem;
          grid-template-columns: repeat(5, minmax(0, 1fr));
        }

        .summary-card {
          background: #fff;
          border: 1px solid #e6edf8;
          border-radius: 16px;
          padding: 0.95rem;
          display: flex;
          justify-content: space-between;
          align-items: center;
          box-shadow: 0 10px 22px rgba(15, 23, 42, 0.06);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }

        .summary-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 14px 26px rgba(15, 23, 42, 0.12);
        }

        .summary-card p {
          margin: 0;
          font-size: 0.8rem;
          color: #5f708b;
        }

        .summary-card h3 {
          margin: 0.25rem 0 0;
          color: #0e2a50;
          font-size: 1.15rem;
        }

        .icon-wrap {
          width: 2.2rem;
          height: 2.2rem;
          border-radius: 12px;
          display: grid;
          place-items: center;
          color: #0d63f3;
          background: #eaf2ff;
        }

        .actions-grid {
          display: grid;
          gap: 0.7rem;
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .actions-grid button {
          border: none;
          padding: 0.7rem 0.85rem;
          border-radius: 12px;
          background: #edf3ff;
          color: #10386b;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.45rem;
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
        }

        .actions-grid button:hover {
          background: #dbe9ff;
          transform: translateY(-1px);
          box-shadow: 0 8px 16px rgba(26, 68, 137, 0.18);
        }

        .actions-grid button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .charts-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.9rem;
        }

        .chart-card:last-child {
          grid-column: span 2;
        }

        .chart-head {
          display: flex;
          align-items: center;
          gap: 0.45rem;
          color: #15355d;
          margin-bottom: 0.75rem;
        }

        .chart-head h3 {
          margin: 0;
          font-size: 0.95rem;
        }

        .chart-bars {
          min-height: 190px;
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 0.7rem;
          align-items: end;
        }

        .chart-bar-col {
          display: grid;
          justify-items: center;
          gap: 0.35rem;
        }

        .chart-bar-col span {
          font-size: 0.78rem;
          color: #5f708b;
        }

        .chart-bar-stack {
          width: 100%;
          min-width: 20px;
          height: 148px;
          border-radius: 10px;
          background: #f1f5fb;
          display: flex;
          flex-direction: column-reverse;
          overflow: hidden;
        }

        .seg {
          width: 100%;
          transition: all 0.3s ease;
        }

        .seg.canteen { background: #0d63f3; }
        .seg.library { background: #06b6d4; }
        .seg.stationery { background: #14b8a6; }

        .pie-wrap {
          display: grid;
          grid-template-columns: 180px 1fr;
          align-items: center;
          gap: 1rem;
        }

        .pie {
          width: 180px;
          height: 180px;
          border-radius: 50%;
          box-shadow: inset 0 0 0 14px #fff;
          border: 1px solid #e4ebf7;
          margin: 0 auto;
        }

        .legend {
          display: grid;
          gap: 0.4rem;
        }

        .legend-row {
          display: grid;
          grid-template-columns: 10px 1fr auto;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.86rem;
          color: #536682;
        }

        .dot {
          width: 10px;
          height: 10px;
          border-radius: 99px;
        }

        .horizontal-bars {
          display: grid;
          gap: 0.45rem;
        }

        .horizontal-row {
          display: grid;
          grid-template-columns: 120px 1fr auto;
          align-items: center;
          gap: 0.65rem;
          font-size: 0.86rem;
          color: #536682;
        }

        .line-bg {
          height: 9px;
          background: #edf2fa;
          border-radius: 99px;
          overflow: hidden;
        }

        .line-fill {
          height: 100%;
          background: linear-gradient(90deg, #0d63f3, #38bdf8);
          border-radius: 99px;
        }

        .line-chart-wrap {
          display: grid;
          gap: 0.6rem;
        }

        .line-svg {
          width: 100%;
          max-height: 230px;
          background: #fbfdff;
          border: 1px solid #e4ebf7;
          border-radius: 12px;
        }

        .line-labels {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 0.35rem;
          text-align: center;
          color: #5b6c87;
          font-size: 0.78rem;
        }

        .leaderboard {
          display: grid;
          gap: 0.5rem;
        }

        .leader-row {
          display: grid;
          grid-template-columns: minmax(180px, 240px) 1fr auto;
          align-items: center;
          gap: 0.6rem;
        }

        .leader-meta {
          display: flex;
          gap: 0.5rem;
          align-items: center;
        }

        .leader-meta p {
          margin: 0;
          font-size: 0.88rem;
          color: #19395f;
          font-weight: 600;
        }

        .leader-meta small {
          color: #6a7b96;
        }

        .rank {
          width: 30px;
          height: 30px;
          border-radius: 10px;
          display: grid;
          place-items: center;
          font-size: 0.78rem;
          background: #edf4ff;
          color: #1655af;
          font-weight: 700;
        }

        .leader-bar-bg {
          background: #edf2fa;
          height: 10px;
          border-radius: 99px;
          overflow: hidden;
        }

        .leader-bar-fill {
          height: 100%;
          background: linear-gradient(90deg, #0d63f3, #0ea5e9);
          border-radius: 99px;
        }

        .details-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0.8rem;
        }

        .detail-card h3 {
          margin: 0 0 0.45rem;
          color: #133563;
          font-size: 1rem;
        }

        .detail-metrics {
          display: grid;
          gap: 0.3rem;
          margin-bottom: 0.5rem;
        }

        .detail-metrics p {
          margin: 0;
          font-size: 0.84rem;
          color: #526580;
        }

        .detail-card h4 {
          margin: 0.35rem 0;
          font-size: 0.86rem;
          color: #2d476f;
        }

        .detail-card ul {
          list-style: none;
          padding: 0;
          margin: 0;
          display: grid;
          gap: 0.3rem;
        }

        .detail-card li {
          border: 1px solid #e8edf7;
          border-radius: 10px;
          padding: 0.4rem;
          display: grid;
          grid-template-columns: 1fr 1fr auto;
          font-size: 0.75rem;
          color: #5f708b;
        }

        .state-box {
          background: #ffffff;
          border: 1px dashed #b7c7df;
          border-radius: 12px;
          padding: 1rem;
          text-align: center;
          color: #30507f;
        }

        .state-box.error {
          border: 1px solid #f4c8c8;
          background: #fff5f5;
          color: #b4232a;
        }

        .state-box.info {
          border: 1px dashed #a3d5ff;
          background: #f0f8ff;
          color: #0a4fcc;
        }

        .state-box p {
          margin: 0;
        }

        @media (max-width: 1200px) {
          .summary-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .details-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }

        @media (max-width: 900px) {
          .filters-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .actions-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .charts-grid { grid-template-columns: 1fr; }
          .chart-card:last-child { grid-column: auto; }
          .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .details-grid { grid-template-columns: 1fr; }
          .pie-wrap { grid-template-columns: 1fr; }
          .horizontal-row { grid-template-columns: 95px 1fr auto; }
        }

        @media (max-width: 640px) {
          .analytics-page { padding: 0.8rem; }
          .hero { flex-direction: column; align-items: flex-start; }
          .actions-grid, .filters-grid, .summary-grid { grid-template-columns: 1fr; }
          .line-labels { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .leader-row { grid-template-columns: 1fr; }
          .detail-card li { grid-template-columns: 1fr; gap: 0.15rem; }
        }
      `}</style>
    </div>
  );
}
