import React, { useState, useEffect } from "react";
import { UserPlus, Users, X, Trash2, Edit2 } from "lucide-react";
import AdmissionDeposit from "./AdmissionDeposit";
import "./StudentManagement.css";

export default function StudentManagement() {
  const [students, setStudents] = useState([]);
  const [statusFilter, setStatusFilter] = useState('active');
  const [showForm, setShowForm] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState(null); // Track which student is being edited
  const [formData, setFormData] = useState({
    name: "",
    roll: "",
    dept: "",
    section: "",
    sem: "",
    imageUrl: "",
    email: "",
    phone: "",
    coins: 50, // Default 50 coins
    parentName: "", // Parent name
    parentEmail: "", // Parent email
    parentPhone: "", // Parent phone
    parentDepositAmount: "", // Optional parent deposit for wallet
  });
  const [calculatedWallet, setCalculatedWallet] = useState(0); // For UI preview

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    
    // Update calculated wallet balance when deposit amount changes
    if (name === 'parentDepositAmount') {
      const amount = parseFloat(value) || 0;
      setCalculatedWallet(amount); // 1 INR = 1 EduCoin conversion
    }
  };

  const handleDelete = async (student) => {
    if (!student?._id) return;
    const nextStatus = String(student.status || 'active').toLowerCase() === 'inactive' ? 'active' : 'inactive';
    const ok = window.confirm(
      nextStatus === 'inactive'
        ? 'Mark this student as Inactive? Student and transaction records will be preserved.'
        : 'Mark this student as Active?'
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/admin/student/${student._id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      const json = await res.json();
      if (json && json.success) {
        // refresh list
        fetchStudents();
      } else {
        alert('Failed to update student status.');
      }
    } catch (err) {
      console.error('Status update error', err);
      alert('Server error while updating student status.');
    }
  };

  const handleEdit = (student) => {
    setEditingStudentId(student._id);
    setFormData({
      name: student.name || "",
      roll: student.roll || "",
      dept: student.dept || "",
      section: student.section || "",
      sem: student.sem || "",
      imageUrl: student.imageUrl || "",
      email: student.email || "",
      phone: student.phone || "",
      coins: student.coins || 50,
      parentName: student.parentName || "",
      parentEmail: student.parentEmail || "",
      parentPhone: student.parentPhone || "",
      parentDepositAmount: student.wallet_balance || "", // Pre-fill wallet balance as deposit
    });
    setCalculatedWallet(student.wallet_balance || 0);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingStudentId(null);
    setFormData({
      name: "",
      roll: "",
      dept: "",
      section: "",
      sem: "",
      imageUrl: "",
      email: "",
      phone: "",
      coins: 50,
      parentName: "",
      parentEmail: "",
      parentPhone: "",
      parentDepositAmount: "",
      status: 'active'
    });
    setCalculatedWallet(0);
  };

  // For option A: selecting images that already exist inside `src/assets`.
  // The select input in the form sets `formData.imageUrl` directly via handleChange.

  // Upload a new image to the server (saves into server/uploads) and set imageUrl
  const handleStudentUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Please select an image file'); return; }
    try {
      const fd = new FormData();
      fd.append('image', file);
      let res = await fetch('/api/admin/student/upload', { method: 'POST', body: fd });
      // fallback if dev proxy not configured
      if (res.status === 404) {
        res = await fetch('http://localhost:5000/api/admin/student/upload', { method: 'POST', body: fd });
      }
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || 'Upload failed');
      }
      const json = await res.json();
      if (json && json.url) {
        setFormData(prev => ({ ...prev, imageUrl: json.url }));
      } else {
        alert(json.message || 'Upload failed');
      }
    } catch (err) {
      console.error('Image upload error', err);
      // Surface server/response message to user to aid debugging
      alert(err && err.message ? String(err.message) : 'Failed to upload image');
    }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();

    if (!formData.name || !formData.roll || !formData.dept || !formData.email || !formData.sem) {
      alert("Please fill in all required fields!");
      return;
    }

    // Validate parent deposit if provided
    const depositAmount = formData.parentDepositAmount ? parseFloat(formData.parentDepositAmount) : 0;
    const MIN_DEPOSIT = 500;
    const MAX_DEPOSIT = 50000;

    if (depositAmount > 0) {
      if (depositAmount < MIN_DEPOSIT) {
        alert(`Minimum deposit amount is ₹${MIN_DEPOSIT}`);
        return;
      }
      if (depositAmount > MAX_DEPOSIT) {
        alert(`Maximum deposit amount is ₹${MAX_DEPOSIT}`);
        return;
      }
    }

    const studentData = {
      ...formData,
      coins: 50, // Always 50 initial coins
      parentDepositAmount: depositAmount > 0 ? depositAmount : undefined, // Only send if > 0
    };

    // If admin didn't set a password, default it to the student's name so roll + name login works.
    if (!studentData.password) studentData.password = studentData.name;

    try {
      const url = editingStudentId ? `/api/admin/student/${editingStudentId}` : "/api/admin/student";
      const method = editingStudentId ? "PUT" : "POST";
      
      const response = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(studentData),
      });
      
      const result = await response.json();
      if (result.success) {
        // Fetch updated students list
        fetchStudents();
        closeForm();
        alert(editingStudentId ? "Student updated successfully!" : "Student added successfully!");
      } else {
        // show server-provided message/details when available
        console.error('Operation failed:', result);
        const msg = result.message || (editingStudentId ? 'Failed to update student.' : 'Failed to add student to database.');
        if (result.details) {
          // if details is an object of field errors, join into a readable string
          try {
            const detailsText = typeof result.details === 'object'
              ? Object.entries(result.details).map(([k,v]) => `${k}: ${v}`).join('\n')
              : String(result.details);
            alert(`${msg}\n${detailsText}`);
          } catch (e) {
            alert(msg);
          }
        } else {
          alert(msg);
        }
      }
    } catch (err) {
      alert("Server error. Please try again later.");
    }
  };

  // Fetch all students from backend
  const fetchStudents = () => {
    fetch(`/api/admin/student?status=${encodeURIComponent(statusFilter)}`, { method: "GET" })
      .then((res) => res.json())
      .then((data) => {
        // The API returns an object: { success: true, students: [...] }
        // but older endpoints or tests might return the array directly. Normalize both shapes.
        let list = [];
        if (Array.isArray(data)) {
          list = data;
        } else if (data && Array.isArray(data.students)) {
          list = data.students;
        } else if (data && Array.isArray(data.data)) {
          // some endpoints use `data` field
          list = data.data;
        } else {
          list = [];
        }

        // handle older records that may still have `year` instead of `sem`
        const normalized = list.map((s) => ({
          ...s,
          sem: s.sem || s.year || "",
          status: String(s.status || 'active').toLowerCase()
        }));
        setStudents(normalized);
      })
      .catch((err) => console.error("Error fetching students", err));
  };

  useEffect(() => {
    fetchStudents();
  }, [statusFilter]);

  return (
    <div className="student-dashboard">
      <h1 className="page-title">Admin Dashboard</h1>

      <div className="card">
        <div className="card-header">
          <div className="header-left">
            <Users size={28} color="#4f46e5" />
            <h2>Student Roster Management</h2>
          </div>
          <button className="add-btn" onClick={() => setShowForm(true)}>
            <UserPlus size={18} />
            <span>Add New Student</span>
          </button>
        </div>

        <div className="table-container">
          <h3 className="table-title">
            Current Student Roster ({students.length})
          </h3>

          <div className="student-status-filters">
            <button
              type="button"
              className={`status-filter-btn ${statusFilter === 'active' ? 'active' : ''}`}
              onClick={() => setStatusFilter('active')}
            >
              Active Students
            </button>
            <button
              type="button"
              className={`status-filter-btn ${statusFilter === 'inactive' ? 'active' : ''}`}
              onClick={() => setStatusFilter('inactive')}
            >
              Inactive Students
            </button>
            <button
              type="button"
              className={`status-filter-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              All Students
            </button>
          </div>

          <table className="student-table">
            <thead>
              <tr>
                <th className="col-photo">PHOTO</th>
                <th className="col-name">NAME</th>
                <th className="col-roll">ROLL NO</th>
                <th className="col-dept">CLASS/DEPT</th>
                <th className="col-section">SECTION</th>
                <th className="col-sem">SEM</th>
                <th className="col-email">EMAIL</th>
                <th className="col-parent-name">PARENT NAME</th>
                <th className="col-parent-phone">PARENT PHONE</th>
                <th className="col-parent-email">PARENT EMAIL</th>
                <th className="col-coins">EDUCOINS</th>
                <th className="col-status">STATUS</th>
                <th className="col-actions">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {students.length === 0 ? (
                <tr>
                  <td colSpan="13" className="empty-msg">
                    No student records found.
                  </td>
                </tr>
              ) : (
                students.map((s, i) => (
                  <tr key={s._id || i} className={s.status === 'inactive' ? 'student-row-inactive' : ''}>
                    <td className="col-photo">
                      {s.imageUrl ? (
                        <img src={s.imageUrl} alt={s.name} style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4 }} />
                      ) : (
                        <div style={{ width: 32, height: 32, borderRadius: 4, background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af', fontSize: '0.75rem' }}>-</div>
                      )}
                    </td>
                    <td className="col-name">
                      <span className="mobile-label">NAME:</span> {s.name}
                      {s.status === 'inactive' ? <span className="status-tag inactive">Inactive</span> : null}
                    </td>
                    <td className="col-roll"><span className="mobile-label">ROLL:</span> {s.roll}</td>
                    <td className="col-dept"><span className="mobile-label">DEPT:</span> {s.dept}</td>
                    <td className="col-section"><span className="mobile-label">SEC:</span> {s.section || '-'}</td>
                    <td className="col-sem"><span className="mobile-label">SEM:</span> {s.sem}</td>
                    <td className="col-email"><span className="mobile-label">EMAIL:</span> {s.email}</td>
                    <td className="col-parent-name"><span className="mobile-label">PARENT:</span> {s.parentName || '-'}</td>
                    <td className="col-parent-phone"><span className="mobile-label">PHONE:</span> {s.parentPhone || '-'}</td>
                    <td className="col-parent-email"><span className="mobile-label">P-EMAIL:</span> {s.parentEmail || '-'}</td>
                    <td className="col-coins"><span className="mobile-label">COINS:</span> <strong>{(s.coins || 0) + (s.wallet_balance || 0)}</strong></td>
                    <td className="col-status">
                      <span className={`status-tag ${s.status === 'inactive' ? 'inactive' : 'active'}`}>
                        {s.status === 'inactive' ? 'Inactive' : 'Active'}
                      </span>
                    </td>
                    <td className="col-actions" style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                      <button
                        className="edit-btn"
                        onClick={() => handleEdit(s)}
                        title="Edit student"
                        aria-label={`Edit ${s.name}`}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        className="delete-btn"
                        onClick={() => handleDelete(s)}
                        title={s.status === 'inactive' ? 'Mark Active' : 'Mark Inactive'}
                        aria-label={`${s.status === 'inactive' ? 'Mark Active' : 'Mark Inactive'} ${s.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h3>{editingStudentId ? "Edit Student" : "Add New Student"}</h3>
              <button
                className="close-btn"
                onClick={() => closeForm()}
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddStudent} className="student-form" autoComplete="on">
              <label htmlFor="name">Name<span>*</span></label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter full name"
                required
              />

              <label htmlFor="roll">Roll No<span>*</span></label>
              <input
                id="roll"
                name="roll"
                type="text"
                autoComplete="off"
                value={formData.roll}
                onChange={handleChange}
                placeholder="Enter roll number"
                required
              />

              <label htmlFor="dept">Class/Dept<span>*</span></label>
              <input
                id="dept"
                name="dept"
                type="text"
                autoComplete="off"
                value={formData.dept}
                onChange={handleChange}
                placeholder="Enter class or department"
                required
              />

              <label htmlFor="section">Section</label>
              <input
                id="section"
                name="section"
                type="text"
                autoComplete="off"
                value={formData.section}
                onChange={handleChange}
                placeholder="Enter section (optional)"
              />

              <label htmlFor="sem">Sem<span>*</span></label>
              <input
                id="sem"
                name="sem"
                type="text"
                autoComplete="off"
                value={formData.sem}
                onChange={handleChange}
                placeholder="Enter semester (e.g. 2nd Sem)"
                required
              />

              <label htmlFor="upload">Upload Photo (or choose existing asset)</label>
              <input id="upload" name="upload" type="file" accept="image/*" onChange={handleStudentUpload} />

              {/* Removed asset-picker per request; admins can upload images only */}

              {formData.imageUrl && (
                <div style={{ gridColumn: 'span 2', marginTop: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <img src={formData.imageUrl} alt="preview" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }} />
                  <div style={{ fontSize: 0.95 + 'rem', color: '#374151' }}>Preview</div>
                </div>
              )}


              <label htmlFor="email">Email<span>*</span></label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter email"
                required
              />

              <label htmlFor="phone">Phone</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={formData.phone}
                onChange={handleChange}
                placeholder="Enter phone number"
              />

              <label htmlFor="coins">EduCoins (default: 50)</label>
              <input
                id="coins"
                name="coins"
                type="number"
                autoComplete="off"
                value={formData.coins}
                onChange={handleChange}
                placeholder="Enter coins"
              />

              {/* ═══════════════════════════════════════════════════════════ */}
              {/* PARENT DETAILS SECTION */}
              {/* ═══════════════════════════════════════════════════════════ */}
              <div style={{ gridColumn: 'span 2', paddingTop: '12px' }}>
                <hr style={{ border: 'none', borderTop: '2px solid #e5e7eb', margin: '0 0 16px 0' }} />
                <h4 style={{ margin: '0 0 16px 0', color: '#0a2d56', fontSize: '16px' }}>Parent/Guardian Details</h4>
              </div>

              <label htmlFor="parentName">Parent/Guardian Name</label>
              <input
                id="parentName"
                name="parentName"
                type="text"
                autoComplete="name"
                value={formData.parentName}
                onChange={handleChange}
                placeholder="Enter parent name"
              />

              <label htmlFor="parentEmail">Parent Email</label>
              <input
                id="parentEmail"
                name="parentEmail"
                type="email"
                autoComplete="email"
                value={formData.parentEmail}
                onChange={handleChange}
                placeholder="Enter parent email"
              />

              <label htmlFor="parentPhone">Parent Phone</label>
              <input
                id="parentPhone"
                name="parentPhone"
                type="tel"
                autoComplete="tel"
                value={formData.parentPhone}
                onChange={handleChange}
                placeholder="Enter parent phone number"
              />

              {/* ═══════════════════════════════════════════════════════════ */}
              {/* ADMISSION DEPOSIT SECTION (Enhanced Component) */}
              {/* ═══════════════════════════════════════════════════════════ */}
              <div style={{ gridColumn: 'span 2', paddingTop: '12px' }}>
                <hr style={{ border: 'none', borderTop: '2px solid #e5e7eb', margin: '0 0 16px 0' }} />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <AdmissionDeposit
                  studentName={formData.name}
                  studentRoll={formData.roll}
                  depositAmount={formData.parentDepositAmount}
                  parentName={formData.parentName || ""}
                  onDepositChange={(value) => setFormData(prev => ({ ...prev, parentDepositAmount: value }))}
                  onParentNameChange={(value) => setFormData(prev => ({ ...prev, parentName: value }))}
                  isProcessing={false}
                />
              </div>

              <button type="submit" className="submit-btn" title={editingStudentId ? "Update Student" : "Save Student"} aria-label={editingStudentId ? "Update Student" : "Save Student"}>
                {editingStudentId ? "Update Student" : "Save Student"}
              </button>
            </form>
          </div>
        </div>
      )}
    <style>{`
      /* compact modal & form styles to reduce size and spacing and prevent overflow */
      .modal-overlay {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        background: rgba(0,0,0,0.35);
        z-index: 80;
      }

      .modal {
        max-width: 520px; /* slightly narrower */
        width: 100%;
        padding: 14px;
        box-sizing: border-box;
        border-radius: 10px;
        background: #fff;
        /* prevent modal from exceeding viewport height */
        max-height: 80vh;
        overflow: auto;
      }

      .modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }

      .modal-header h3 {
        margin: 0;
        font-size: 1rem;
      }

      .student-form {
        -webkit-user-select: auto;
        user-select: auto;
        display: grid;
        grid-template-columns: 1fr 1fr; /* two-column compact layout on wide screens */
        gap: 8px 10px;
        align-items: start;
      }

      /* make each label span both columns for clarity where needed */
      .student-form label {
        grid-column: span 2;
        font-size: 0.87rem;
        margin-bottom: 4px;
      }

      .student-form input,
      .student-form select,
      .student-form textarea {
        width: 100%;
        padding: 6px 8px;
        font-size: 0.92rem;
        border-radius: 6px;
        border: 1px solid #d1d5db;
        box-sizing: border-box;
      }

      /* make the submit button span both columns and be compact */
      .student-form .submit-btn {
        grid-column: span 2;
        padding: 8px 10px;
        font-size: 0.95rem;
        border-radius: 8px;
      }

      /* responsive: stack inputs on small screens */
      @media (max-width: 720px) {
        .student-form {
          grid-template-columns: 1fr;
        }
        .student-form label { grid-column: span 1; }
        .student-form .submit-btn { grid-column: span 1; }
        .modal { padding: 12px; }
      }
    `}</style>
    <style>{`
      /* edit button styling */
      .edit-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 6px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        color: #3b82f6; /* blue */
        cursor: pointer;
      }

      .edit-btn:hover { background: rgba(59,130,246,0.06); border-color: rgba(59,130,246,0.12); }

      /* delete button styling */
      .delete-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 6px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        color: #ef4444; /* red */
        cursor: pointer;
      }
      .delete-btn:hover { background: rgba(239,68,68,0.06); border-color: rgba(239,68,68,0.12); }
    `}</style>
    </div>
  );
}
