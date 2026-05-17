import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import AdminLogin from "./admin/AdminLogin";
import AdminDashboard from "./admin/AdminDashboard";
import CanteenTransactionsPage from "./admin/CanteenTransactionsPage";
import StationeryTransactionsPage from "./admin/StationeryTransactionsPage";
import LibraryTransactionsPage from "./admin/LibraryTransactionsPage";
import MonthlyReportsPage from "./admin/MonthlyReportsPage";
import SimpleAnalytics from "./admin/SimpleAnalytics";
import StudentTransactionsPage from "./admin/StudentTransactionsPage";
import EventsManagement from "./admin/EventsManagement";
import TeacherManager from "./admin/TeacherManager";
import TeacherTimetable from "./admin/TeacherTimetable";
import StudentManagement from "./admin/StudentManagement";
import BlockchainAdmin from "./admin/BlockchainAdmin";
import StudentLogin from "./student/StudentLogin";
import HomePage from "./student/HomePage";
import StudentDashboard from "./student/StudentDashboard";
import TeacherLogin from "./teacher/TeacherLogin";
import TeacherProfile from "./teacher/TeacherProfile";
import Attendance from "./teacher/Attendance";
import InternalMarks from "./teacher/InternalMarks";
import AssetsPreview from "./AssetsPreview";
import CanteenPage from "./canteen/CanteenPage";
import CanteenLogin from "./canteen/CanteenLogin";
import LibrarianLogin from "./library/LibrarianLogin";
import LibraryDashboard from "./library/LibraryDashboard";
import AddBooks from "./library/AddBooks";
import IssueBook from "./library/IssueBook";
import IssueBookModern from "./library/IssueBook_Modern";
import DueList from "./library/DueList";
import ReturnedList from "./library/ReturnedList";
import Penalty from "./library/Penalty";
import IssuedStudents from "./library/IssuedStudents";
import StationaryLogin from "./stationary/StationaryLogin";
import StationaryDashboard from "./stationary/StationaryDashboard";
import ParentLogin from "./parent/ParentLogin";
import ParentDashboard from "./parent/ParentDashboard";
import EventDetails from "./EventDetails";
import PlacementModule from "./student/PlacementModule";
import DsaEditorPage from "./student/DsaEditorPage";

const App = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const handleDropdownChange = (e) => {
    const value = e.target.value;
    if (value) {
      navigate(value);
    }
  };

  // Determine current user type path based on route
  const getCurrentUserPath = () => {
    const path = location.pathname;
    if (path.includes('/admin')) return '/admin/login';
    if (path.includes('/teacher')) return '/teacher/login';
    if (path.includes('/student')) return '/student/login';
    if (path.includes('/canteen')) return '/canteen/login';
    if (path.includes('/library')) return '/library/login';
    if (path.includes('/stationary')) return '/stationary/login';
    if (path.includes('/parent')) return '/parent/login';
    return '';
  };

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f3f4f6" }}>
      {/* Navbar */}
      <nav style={{
        backgroundColor: "#031b51ff",
        boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)"
      }}>
        <div style={{
          maxWidth: "80rem",
          margin: "0 auto",
          padding: "0 1rem"
        }}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            height: "4rem"
          }}>
            {/* Logo/Brand */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <div style={{
                width: "2.5rem",
                height: "2.5rem",
                backgroundColor: "rgba(255, 255, 255, 0.2)",
                borderRadius: "0.375rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.5rem",
                border: "2px solid rgba(8, 7, 7, 0.3)"
              }}>
                🎓
              </div>
              <h1 style={{
                color: "white",
                fontSize: "1.200rem",
                fontWeight: "bold",
                letterSpacing: "0.05em"
              }}>
                ARC (Academic Reward Credits) System
              </h1>
            </div>

            {/* User Type Dropdown */}
            <div style={{
              display: "flex",
              alignItems: "center",
              marginLeft: "auto"
            }}>
              <select
                id="userType"
                name="userType"
                style={{
                  padding: "0.5rem 1rem",
                  border: "2px solid rgba(255, 255, 255, 0.3)",
                  borderRadius: "0.5rem",
                  backgroundColor: "rgba(255, 255, 255, 0.1)",
                  color: "white",
                  fontWeight: "500",
                  cursor: "pointer",
                  fontSize: "1rem",
                  transition: "all 0.2s ease"
                }}
                value={getCurrentUserPath()}
                onChange={handleDropdownChange}
                title="User Type Dropdown"
                onMouseEnter={(e) => e.target.style.backgroundColor = "rgba(255, 255, 255, 0.2)"}
                onMouseLeave={(e) => e.target.style.backgroundColor = "rgba(255, 255, 255, 0.1)"}
              >
                <option value="" disabled style={{ backgroundColor: "#1f2937" }}>
                  Select User Type
                </option>
                <option value="/admin/login" style={{ backgroundColor: "#1f2937" }}>
                  👨‍💼 Admin
                </option>
                <option value="/teacher/login" style={{ backgroundColor: "#1f2937" }}>
                  👨‍🏫 Teacher
                </option>
                <option value="/student/login" style={{ backgroundColor: "#1f2937" }}>
                  🎓 Student
                </option>
                <option value="/parent/login" style={{ backgroundColor: "#1f2937" }}>
                  👨‍👩‍👧‍👦 Parent
                </option>
                <option value="/canteen/login" style={{ backgroundColor: "#1f2937" }}>
                  🍽️ Canteen
                </option>
                <option value="/library/login" style={{ backgroundColor: "#1f2937" }}>
                  📚 Librarian
                </option>
                <option value="/stationary/login" style={{ backgroundColor: "#1f2937" }}>
                  📝 Stationary
                </option>
              </select>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center"
      }}>
        <Routes>
          <Route path="/" element={<StudentLogin />} />
          <Route path="/student/login" element={<StudentLogin />} />
          <Route path="/student" element={<HomePage />} />
          <Route path="/student/dashboard" element={<HomePage />} />
          <Route path="/teacher/login" element={<TeacherLogin />} />
          <Route path="/teacher/:id" element={<TeacherProfile />} />
          <Route path="/teacher/:id/attendance" element={<Attendance />} />
          <Route path="/teacher/:id/internal-marks" element={<InternalMarks />} />
          <Route path="/student/placement" element={<PlacementModule />} />
          <Route path="/student/placement/dsa" element={<DsaEditorPage />} />
          
          <Route path="/parent/login" element={<ParentLogin />} />
          <Route path="/parent/dashboard" element={<ParentDashboard />} />
          <Route path="/assets" element={<AssetsPreview />} />
          <Route path="/canteen/login" element={<CanteenLogin />} />
          <Route path="/canteen" element={<CanteenPage />} />
          <Route path="/library/login" element={<LibrarianLogin />} />
          <Route path="/library" element={<LibraryDashboard />} />
          <Route path="/library/add-books" element={<AddBooks />} />
          <Route path="/library/issue-book" element={<IssueBookModern />} />
          <Route path="/library/issued-students" element={<IssuedStudents />} />
          <Route path="/library/due-list" element={<DueList />} />
          <Route path="/library/returned-list" element={<ReturnedList />} />
          <Route path="/library/penalty" element={<Penalty />} />
          <Route path="/stationary/login" element={<StationaryLogin />} />
          <Route path="/stationary" element={<StationaryDashboard />} />
          <Route path="/event/:id" element={<EventDetails />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/transactions/canteen" element={<CanteenTransactionsPage />} />
          <Route path="/admin/transactions/stationery" element={<StationeryTransactionsPage />} />
          <Route path="/admin/transactions/library" element={<LibraryTransactionsPage />} />
          <Route path="/admin/transactions/students" element={<StudentTransactionsPage />} />
          <Route path="/admin/reports/monthly" element={<MonthlyReportsPage />} />
          <Route path="/admin/analytics" element={<SimpleAnalytics />} />
          <Route path="/admin/leaderboard" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/events" element={<EventsManagement />} />
          <Route path="/admin/teacher-management" element={<TeacherManager />} />
          <Route path="/admin/teacher/:id/timetable" element={<TeacherTimetable />} />
          <Route path="/admin/student-management" element={<StudentManagement />} />
          <Route path="/admin/blockchain" element={<BlockchainAdmin />} />
          <Route path="/admin/main" element={<AdminDashboard />} />
          
        </Routes>
      </div>
    </div>
  );
};

export default App;