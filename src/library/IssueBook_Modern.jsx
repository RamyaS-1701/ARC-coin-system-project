import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Zap, AlertTriangle, QrCode, Camera, X } from 'lucide-react';
import './IssueBook_Modern.css';

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

export default function IssueBookModern() {
  const navigate = useNavigate();
  
  // Data states
  const [students, setStudents] = useState([]);
  const [books, setBooks] = useState([]);
  const [issuedList, setIssuedList] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // UI states
  const [searchText, setSearchText] = useState('');
  const [expandedDepts, setExpandedDepts] = useState(new Set());
  
  // Panel states
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [selectedBook, setSelectedBook] = useState(null);
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [issuing, setIssuing] = useState(false);
  
  // Student wallet data
  const [studentWallets, setStudentWallets] = useState({});
  
  // Fine payment states
  const [showQRScanner, setShowQRScanner] = useState(false);
  
  // Return book states
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returningBook, setReturningBook] = useState(false);
  const [returnStudent, setReturnStudent] = useState(null);
  const [returnIssuedBook, setReturnIssuedBook] = useState(null);
  const [returnScanned, setReturnScanned] = useState(false);
  const [showReturnQR, setShowReturnQR] = useState(false);
  
  // Barcode scanner states
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scannedStudentDetails, setScannedStudentDetails] = useState(null);
  const [scannerLoading, setScannerLoading] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerMessage, setScannerMessage] = useState('');
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [successTransaction, setSuccessTransaction] = useState(null);
  
  // Html5Qrcode scanner refs
  const scannerInstanceRef = useRef(null);
  const scannerStartingRef = useRef(false);
  const scanLockRef = useRef(false);

  // ============ DATA LOADING ============
  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [sRes, bRes, iRes] = await Promise.all([
          fetch(`${API_BASE}/api/admin/student`),
          fetch(`${API_BASE}/api/library/books`),
          fetch(`${API_BASE}/api/library/issued?active=true`)
        ]);

        if (!sRes.ok || !bRes.ok) throw new Error('Failed to fetch data');

        const sJson = await sRes.json();
        const bJson = await bRes.json();
        const iJson = await iRes.json();

        const studentsData = Array.isArray(sJson) ? sJson : (sJson.students || sJson.data || []);
        const booksData = Array.isArray(bJson) ? bJson : (bJson.books || bJson.data || []);
        const issuedData = Array.isArray(iJson) ? iJson : (iJson.issued || iJson.data || []);

        setStudents(studentsData || []);
        setBooks(booksData || []);
        setIssuedList(issuedData || []);

        // Fetch EduCoin wallets for all students
        fetchStudentWallets(studentsData || []);
      } catch (err) {
        console.error('Load error:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Fetch EduCoin balance for students
  const fetchStudentWallets = useCallback(async (studentsData) => {
    const wallets = {};
    
    for (const student of studentsData) {
      const roll = student.roll || student.rollNo || student.roll_no || student.studentId || student._id;
      if (!roll) continue;

      try {
        const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(roll)}`);
        if (res.ok) {
          const data = await res.json();
          const totalWallet = typeof data.totalCoins === 'number'
            ? data.totalCoins
            : (typeof data.wallet_balance === 'number' ? data.wallet_balance : Number(data.wallet_balance || 0)) + (typeof data.coins === 'number' ? data.coins : Number(data.coins || 0));
          wallets[String(roll)] = Number.isFinite(totalWallet) ? totalWallet : 0;
        } else {
          wallets[String(roll)] = 0;
        }
      } catch (err) {
        // Wallet fetch failed, use 0
        wallets[String(roll)] = 0;
      }
    }
    
    setStudentWallets(wallets);
  }, []);

  // ============ HELPER FUNCTIONS ============
  
  // Get student roll ID from various possible field names
  const getStudentRoll = (student) => 
    student.roll || student.rollNo || student.roll_no || student.registerNumber || student.reg_no || student.studentId || student._id || '';

  // Get all departments from students
  const getDepartments = useMemo(() => {
    const depts = new Set(students.map(s => s.department || s.dept || 'General'));
    return Array.from(depts).sort();
  }, [students]);

  // Get students grouped by department
  const getStudentsByDept = useMemo(() => {
    const map = new Map();
    students.forEach(s => {
      const dept = s.department || s.dept || 'General';
      if (!map.has(dept)) map.set(dept, []);
      map.get(dept).push(s);
    });
    return map;
  }, [students]);

  // Get active issued book for a student
  const getActiveIssuedBook = (roll) => {
    return (issuedList || []).find(item => {
      if (item.returned) return false;
      const candidates = [item.studentId, item.studentRoll, item.studentRollNo, item.roll];
      return candidates.some(c => c && String(c) === String(roll));
    });
  };

  // Check if book is overdue
  const isBookOverdue = (issuedBook) => {
    if (!issuedBook || !issuedBook.returnDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDate = new Date(issuedBook.returnDate);
    dueDate.setHours(0, 0, 0, 0);
    return dueDate < today;
  };

  // Calculate overdue fine (1 EduCoin per day)
  const calculateFine = (issuedBook) => {
    if (!issuedBook || !issuedBook.returnDate) return 0;
    const dueDate = new Date(issuedBook.returnDate);
    const today = new Date();
    const daysOverdue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
    return Math.max(0, daysOverdue) * 1;
  };

  // Calculate days overdue
  const getDaysOverdue = (issuedBook) => {
    if (!issuedBook || !issuedBook.returnDate) return 0;
    const dueDate = new Date(issuedBook.returnDate);
    const today = new Date();
    const daysOverdue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
    return Math.max(0, daysOverdue);
  };

  // Open issue panel for selected student
  const openIssuePanel = (student) => {
    setSelectedStudent(student);
    setSelectedBook(null);
    setShowQRScanner(false);
    
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    setIssueDate(`${yyyy}-${mm}-${dd}`);

    const dueDate = new Date(today);
    dueDate.setDate(dueDate.getDate() + 14);
    const dyyyy = dueDate.getFullYear();
    const dmm = String(dueDate.getMonth() + 1).padStart(2, '0');
    const ddd = String(dueDate.getDate()).padStart(2, '0');
    setDueDate(`${dyyyy}-${dmm}-${ddd}`);
  };

  // Handle book issue submission
  const handleIssueBook = async () => {
    if (!selectedStudent || !selectedBook || !dueDate) {
      alert('Please select a book and due date');
      return;
    }

    setIssuing(true);
    try {
      const rollVal = getStudentRoll(selectedStudent);
      const payload = {
        studentId: rollVal,
        studentRoll: rollVal,
        studentName: selectedStudent.name || selectedStudent.studentName || '',
        department: selectedStudent.department || selectedStudent.dept || '',
        semester: selectedStudent.semester || selectedStudent.sem || selectedStudent.sem_no || '',
        section: selectedStudent.section || selectedStudent.sectionName || '',
        bookId: selectedBook._id || selectedBook.id,
        bookTitle: selectedBook.title || selectedBook.name || '',
        issueDate: issueDate,
        returnDate: dueDate,
        edcoins: 0,
        issuedBy: 'librarian'
      };

      const res = await fetch(`${API_BASE}/api/library/issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json?.message || 'Failed to issue book');
        return;
      }

      // Update book count
      setBooks(prev => prev.map(b => 
        (String(b._id) === String(json.book._id) || String(b.id) === String(json.book.id))
          ? { ...b, count: json.book.count }
          : b
      ));

      // Add to issued list
      if (json.issued) {
        setIssuedList(prev => [json.issued, ...prev]);
      }

      alert(`✅ Book issued successfully to ${selectedStudent.name || selectedStudent.studentName}`);
      
      // Refresh and close panel
      const updatedStudent = students.find(s => getStudentRoll(s) === getStudentRoll(selectedStudent));
      if (updatedStudent) {
        openIssuePanel(updatedStudent);
      }
    } catch (err) {
      console.error('Issue error:', err);
      alert('Server error while issuing book');
    } finally {
      setIssuing(false);
    }
  };

  // Open return modal for a book
  const openReturnModal = (student, issuedBook) => {
    setReturnStudent(student);
    setReturnIssuedBook(issuedBook);
    setShowReturnModal(true);
    setReturnScanned(false);
    setShowBarcodeScanner(true);
    setScanError('');
    setScannerMessage('Initializing scanner...');
    setScannedStudentDetails(null);
    scanLockRef.current = false;
  };

  // Close return modal
  const closeReturnModal = () => {
    setShowReturnModal(false);
    setReturnStudent(null);
    setReturnIssuedBook(null);
    setReturnScanned(false);
    setShowBarcodeScanner(false);
    setBarcodeInput('');
    setScanError('');
    setScannedStudentDetails(null);
    closeScanner();
  };

  // Calculate fine for return
  const getReturnFine = (issuedBook) => {
    if (!issuedBook || !issuedBook.returnDate) return 0;
    const dueDate = new Date(issuedBook.returnDate);
    const today = new Date();
    const daysLate = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
    return Math.max(0, daysLate) * 1; // 1 EduCoin per day
  };

  // Calculate days late for return
  const getReturnDaysLate = (issuedBook) => {
    if (!issuedBook || !issuedBook.returnDate) return 0;
    const dueDate = new Date(issuedBook.returnDate);
    const today = new Date();
    const daysLate = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
    return Math.max(0, daysLate);
  };

  // Handle return confirmation (no fine)
  const handleReturnOnTime = async () => {
    if (!returnIssuedBook) return;

    setReturningBook(true);
    try {
      const res = await fetch(`${API_BASE}/api/library/return/${returnIssuedBook._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json?.message || 'Failed to return book');
        return;
      }

      // Update issued list
      setIssuedList(prev => 
        prev.map(item => 
          String(item._id) === String(returnIssuedBook._id) 
            ? { ...item, returned: true } 
            : item
        )
      );

      // Increment book count
      setBooks(prev => prev.map(b => 
        (String(b._id) === String(returnIssuedBook.bookId) || String(b.id) === String(returnIssuedBook.bookId))
          ? { ...b, count: (b.count || 0) + 1 }
          : b
      ));

      alert(`✅ Book returned successfully! No fine applied.`);
      closeReturnModal();
    } catch (err) {
      console.error('Return error:', err);
      alert('Server error while returning book');
    } finally {
      setReturningBook(false);
    }
  };

  // Handle return with fine payment
  const handleReturnWithFine = async () => {
    if (!returnIssuedBook || !returnStudent) return;

    setReturningBook(true);
    try {
      const rollVal = getStudentRoll(returnStudent);
      const fineAmount = getReturnFine(returnIssuedBook);

      const res = await fetch(`${API_BASE}/api/library/return-with-educoin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issuedId: returnIssuedBook._id,
          studentId: rollVal,
          penaltyAmount: fineAmount
        })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json?.message || 'Failed to return book');
        return;
      }

      // Update issued list
      setIssuedList(prev => 
        prev.map(item => 
          String(item._id) === String(returnIssuedBook._id) 
            ? { ...item, returned: true, edcoins: fineAmount } 
            : item
        )
      );

      // Increment book count
      setBooks(prev => prev.map(b => 
        (String(b._id) === String(returnIssuedBook.bookId) || String(b.id) === String(returnIssuedBook.bookId))
          ? { ...b, count: (b.count || 0) + 1 }
          : b
      ));

      // Update student wallet
      setStudentWallets(prev => ({
        ...prev,
        [String(rollVal)]: Math.max(0, (prev[String(rollVal)] || 0) - fineAmount)
      }));

      alert(`✅ Book returned! Fine of ${fineAmount} EduCoins deducted from student wallet.`);
      closeReturnModal();
    } catch (err) {
      console.error('Return with fine error:', err);
      alert('Server error while processing return');
    } finally {
      setReturningBook(false);
    }
  };

  const stopLeftoverStreams = (container) => {
    if (!container) return;
    const videos = container.querySelectorAll('video');
    videos.forEach(video => {
      try {
        const stream = video.srcObject;
        if (stream && stream.getTracks) {
          stream.getTracks().forEach(track => {
            try { track.stop(); } catch (e) {}
          });
        }
      } catch (e) {
        // ignore
      }
    });
  };

  const closeScanner = () => {
    if (scannerInstanceRef.current) {
      try { scannerInstanceRef.current.clear(); } catch (e) {}
      scannerInstanceRef.current = null;
    }

    const container = document.getElementById('library-return-scanner');
    if (container) {
      stopLeftoverStreams(container);
      try { container.innerHTML = ''; } catch (e) {}
    }

    setScannerActive(false);
    setScannerMessage('Scanner closed');
  };

  useEffect(() => {
    if (showReturnModal && showBarcodeScanner) {
      setTimeout(() => startScanner(), 120);
    }

    return () => {
      if (scannerInstanceRef.current) {
        try { scannerInstanceRef.current.clear(); } catch (e) {}
        scannerInstanceRef.current = null;
      }
      const container = document.getElementById('library-return-scanner');
      if (container) stopLeftoverStreams(container);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showReturnModal, showBarcodeScanner]);

  const startScanner = async () => {
    if (scannerStartingRef.current) return;
    scannerStartingRef.current = true;
    setScanError('');
    setScannerMessage('Opening scanner...');
    setScannerLoading(false);
    setScannerActive(true);
    scanLockRef.current = false;

    const config = { fps: 10, qrbox: { width: 300, height: 180 } };

    if (scannerInstanceRef.current) {
      try { await scannerInstanceRef.current.clear(); } catch (e) {}
      scannerInstanceRef.current = null;
    }

    const container = document.getElementById('library-return-scanner');
    if (container) {
      container.innerHTML = '';
      stopLeftoverStreams(container);
    }

    if (typeof window.Html5QrcodeScanner === 'undefined') {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = '/node_modules/html5-qrcode/html5-qrcode.min.js';
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load html5-qrcode library'));
          document.head.appendChild(script);
        });
      } catch (err) {
        console.error('Failed to load html5-qrcode library', err);
        setScanError('Failed to load scanner library. Please refresh the page.');
        setScannerMessage('');
        setScannerActive(false);
        scannerStartingRef.current = false;
        return;
      }
    }

    const Html5QrcodeScanner = window.Html5QrcodeScanner;
    if (!Html5QrcodeScanner) {
      setScanError('Scanner library not available.');
      setScannerMessage('');
      setScannerActive(false);
      scannerStartingRef.current = false;
      return;
    }

    const html5QrcodeScanner = new Html5QrcodeScanner('library-return-scanner', config, false);
    scannerInstanceRef.current = html5QrcodeScanner;

    const onScanSuccess = async (decodedText) => {
      if (scanLockRef.current) return;
      scanLockRef.current = true;
      setScannerLoading(true);
      setScannerMessage('Verifying student ID...');
      setScanError('');

      try {
        await html5QrcodeScanner.clear();
      } catch (e) {
        // ignore
      }

      const studentId = decodedText.trim();
      if (!studentId) {
        setScanError('Scanned value invalid. Please try again.');
        setScannerLoading(false);
        setScannerActive(true);
        scanLockRef.current = false;
        return;
      }

      const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(studentId)}`);
      if (!res.ok) {
        setScanError(res.status === 404 ? `Student not found for ID ${studentId}` : `Server error (${res.status})`);
        setScannerLoading(false);
        setScannerActive(true);
        scanLockRef.current = false;
        setTimeout(() => startScanner(), 1500);
        return;
      }

      const data = await res.json();
      const coins = typeof data.coins === 'number' ? data.coins : Number(data.coins || 0);
      const walletBalance = typeof data.totalCoins === 'number'
        ? data.totalCoins
        : (typeof data.wallet_balance === 'number' ? data.wallet_balance : Number(data.wallet_balance || 0)) + coins;

      const scannedDetails = {
        student: {
          name: data.name || returnStudent?.name || returnStudent?.studentName || 'Student',
          department: data.department || data.dept || returnStudent?.department || returnStudent?.dept || '',
          imageUrl: data.imageUrl || ''
        },
        roll: studentId,
        walletBalance,
        verified: true
      };

      setScannedStudentDetails(scannedDetails);
      setReturnScanned(true);
      setScannerMessage('Student verified. Processing overdue fine payment...');
      setScannerLoading(false);
      setScannerActive(false);
      scanLockRef.current = false;

      const expectedRoll = returnStudent ? String(getStudentRoll(returnStudent)).trim().toUpperCase() : '';
      const isExpectedStudent = expectedRoll && expectedRoll === String(studentId).trim().toUpperCase();
      const isLateReturn = returnIssuedBook ? getReturnDaysLate(returnIssuedBook) > 0 : false;
      if (isExpectedStudent && isLateReturn) {
        await processReturnWithBarcodeScan(scannedDetails);
      }
    };
    const onScanFailure = () => {
      // ignore frame-level failures
    };

    html5QrcodeScanner.render(onScanSuccess, onScanFailure);
    scannerStartingRef.current = false;
  };

  const processScannedBarcode = async (barcodeText) => {
    if (!barcodeText.trim()) {
      setScanError('Invalid barcode');
      setScannerLoading(false);
      return;
    }

    setScannerLoading(true);
    setScanError('');
    
    try {
      const scannedRoll = barcodeText.trim().toUpperCase();
      const res = await fetch(`${API_BASE}/api/studentdetails/${encodeURIComponent(scannedRoll)}`);
      if (!res.ok) {
        setScanError(res.status === 404 ? 'Student ID not found. Please verify the barcode.' : 'Error fetching student details.');
        return;
      }

      const walletData = await res.json();
      const coins = typeof walletData.coins === 'number' ? walletData.coins : Number(walletData.coins || 0);
      const walletBalance = typeof walletData.totalCoins === 'number'
        ? walletData.totalCoins
        : (typeof walletData.wallet_balance === 'number' ? walletData.wallet_balance : Number(walletData.wallet_balance || 0)) + coins;

      const scannedDetails = {
        student: {
          name: walletData.name || 'Student',
          department: walletData.department || walletData.dept || '',
          imageUrl: walletData.imageUrl || ''
        },
        roll: scannedRoll,
        walletBalance,
        verified: true
      };

      setScannedStudentDetails(scannedDetails);
      setReturnScanned(true);
      setScannerMessage('Student verified. Processing overdue fine payment...');

      const expectedRoll = returnStudent ? String(getStudentRoll(returnStudent)).trim().toUpperCase() : '';
      const isExpectedStudent = expectedRoll && expectedRoll === scannedRoll;
      const isLateReturn = returnIssuedBook ? getReturnDaysLate(returnIssuedBook) > 0 : false;
      if (isExpectedStudent && isLateReturn) {
        await processReturnWithBarcodeScan(scannedDetails);
      }
    } catch (err) {
      console.error('Barcode processing error:', err);
      setScanError('Error processing barcode. Please try again.');
    } finally {
      setScannerLoading(false);
    }
  };

  const handleManualBarcodeScan = async () => {
    if (!barcodeInput.trim()) {
      setScanError('Please enter student ID');
      return;
    }
    await processScannedBarcode(barcodeInput);
  };

  // Process return with fine payment and transaction logging
  const processReturnWithBarcodeScan = async (scannedDetails = null) => {
    const details = scannedDetails || scannedStudentDetails;
    if (!returnIssuedBook || !returnStudent || !details) return;

    setReturningBook(true);
    try {
      const rollVal = String(scannedDetails?.roll || getStudentRoll(returnStudent) || '').trim().toUpperCase();
      const fineAmount = getReturnFine(returnIssuedBook);
      const txId = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

      // Call return with fine payment API
      const res = await fetch(`${API_BASE}/api/library/return-with-educoin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issuedId: returnIssuedBook._id,
          studentId: rollVal,
          penaltyAmount: fineAmount,
          transactionId: txId,
          libraryWalletCredit: fineAmount
        })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json?.message || 'Failed to process return');
        return;
      }

      const updatedStudent = json.student || {};
      const updatedTransaction = json.transaction || {};
      const walletTotal = (typeof updatedStudent.coins === 'number' ? updatedStudent.coins : Number(updatedStudent.coins || 0)) +
        (typeof updatedStudent.wallet_balance === 'number' ? updatedStudent.wallet_balance : Number(updatedStudent.wallet_balance || 0));
      const previousBalance = typeof updatedTransaction.previousBalance === 'number'
        ? updatedTransaction.previousBalance
        : details.walletBalance;
      const newBalance = typeof updatedTransaction.newBalance === 'number'
        ? updatedTransaction.newBalance
        : Math.max(0, details.walletBalance - fineAmount);

      // Update issued list
      setIssuedList(prev => 
        prev.map(item => 
          String(item._id) === String(returnIssuedBook._id) 
            ? { ...item, returned: true, edcoins: fineAmount } 
            : item
        )
      );

      // Increment book count
      setBooks(prev => prev.map(b => 
        (String(b._id) === String(returnIssuedBook.bookId) || String(b.id) === String(returnIssuedBook.bookId))
          ? { ...b, count: (b.count || 0) + 1 }
          : b
      ));

      // Update student wallet
      setStudentWallets(prev => ({
        ...prev,
        [String(rollVal)]: Number.isFinite(walletTotal) ? walletTotal : Math.max(0, (prev[String(rollVal)] || 0) - fineAmount)
      }));

      // Show success popup with transaction details
      setSuccessTransaction({
        studentName: returnStudent.name || returnStudent.studentName,
        studentRoll: rollVal,
        bookName: returnIssuedBook.bookTitle,
        fineAmount: fineAmount,
        transactionId: updatedTransaction.txID || updatedTransaction._id || txId,
        timestamp: new Date().toLocaleString('en-IN'),
        previousBalance,
        newBalance,
        paymentStatus: 'Success',
        fineReason: 'Overdue Return'
      });

      setShowSuccessPopup(true);
      closeReturnModal();
    } catch (err) {
      console.error('Return with barcode scan error:', err);
      alert('Server error while processing return');
    } finally {
      setReturningBook(false);
    }
  };

  // ============ RENDER ============
  
  if (loading) {
    return (
      <div className="issue-layout">
        <div className="issue-center-loading">Loading...</div>
      </div>
    );
  }

  // Calculate state for selected student
  const selectedStudentRoll = selectedStudent ? getStudentRoll(selectedStudent) : null;
  const activeIssue = selectedStudentRoll ? getActiveIssuedBook(selectedStudentRoll) : null;
  const isOverdue = activeIssue ? isBookOverdue(activeIssue) : false;
  const daysOverdue = activeIssue ? getDaysOverdue(activeIssue) : 0;
  const fineAmount = activeIssue ? calculateFine(activeIssue) : 0;

  return (
    <div className="issue-layout">
      {/* ============ LEFT PANEL - STUDENTS ============ */}
      <div className="issue-left-panel">
        <div className="issue-left-header">
          <h3>Students by Department</h3>
        </div>

        <div className="issue-search-box">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search student by name or roll ID..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="issue-search-input"
          />
        </div>

        {/* Department Sections */}
        <div className="issue-depts-list">
          {getDepartments.map(dept => {
            const deptStudents = getStudentsByDept.get(dept) || [];
            const filteredDeptStudents = deptStudents.filter(student => {
              const roll = getStudentRoll(student);
              const name = (student.name || student.studentName || '').toLowerCase();
              return !searchText || 
                name.includes(searchText.toLowerCase()) || 
                String(roll).includes(searchText);
            });
            
            const isExpanded = expandedDepts.has(dept);

            return (
              <div key={dept} className="issue-dept-section">
                <div 
                  className="issue-dept-header"
                  onClick={() => {
                    const next = new Set(expandedDepts);
                    if (next.has(dept)) {
                      next.delete(dept);
                    } else {
                      next.add(dept);
                    }
                    setExpandedDepts(next);
                  }}
                >
                  <div className="issue-dept-title">
                    <span className="issue-dept-arrow">{isExpanded ? '▼' : '▶'}</span>
                    <span className="issue-dept-name">{dept}</span>
                    <span className="issue-dept-count">{filteredDeptStudents.length} Students</span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="issue-students-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Roll ID</th>
                          <th>Name</th>
                          <th>EduCoin Balance</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDeptStudents.length === 0 ? (
                          <tr><td colSpan={5} className="issue-no-results">No students found</td></tr>
                        ) : (
                          filteredDeptStudents.map(student => {
                            const roll = getStudentRoll(student);
                            const activeIssuedBook = getActiveIssuedBook(roll);
                            const overdue = isBookOverdue(activeIssuedBook);
                            const wallet = typeof studentWallets[String(roll)] === 'number'
                              ? studentWallets[String(roll)]
                              : (typeof student.coins === 'number' ? student.coins : 0);
                            const isSelected = selectedStudent && getStudentRoll(selectedStudent) === roll;

                            return (
                              <tr 
                                key={roll} 
                                className={`issue-student-row ${isSelected ? 'selected' : ''} ${overdue ? 'overdue' : ''}`}
                              >
                                <td className="issue-roll">{roll}</td>
                                <td className="issue-name">{student.name || student.studentName || student.firstName || 'Unnamed'}</td>
                                <td className="issue-balance">
                                  <span className="issue-coin-badge">
                                    <Zap size={14} /> {wallet}
                                  </span>
                                </td>
                                <td className="issue-status">
                                  {!activeIssuedBook ? (
                                    <span className="issue-status-badge no-book">No Book Issued</span>
                                  ) : overdue ? (
                                    <span className="issue-status-badge overdue-badge">
                                      Overdue: {getDaysOverdue(activeIssuedBook)} days
                                    </span>
                                  ) : (
                                    <span className="issue-status-badge issued-badge">
                                      Due: {new Date(activeIssuedBook.returnDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                    </span>
                                  )}
                                </td>
                                <td className="issue-action">
                                  {!activeIssuedBook ? (
                                    <button
                                      className={`issue-btn-action ${!activeIssuedBook ? 'issue-available' : 'issue-disabled'}`}
                                      onClick={() => {
                                        if (!activeIssuedBook) openIssuePanel(student);
                                      }}
                                      disabled={!!activeIssuedBook}
                                    >
                                      {activeIssuedBook ? 'Issued' : 'Issue Book'}
                                    </button>
                                  ) : (
                                    <div className="issue-action-group">
                                      <button
                                        className="issue-btn-action issue-disabled"
                                        disabled={true}
                                        title="Book is issued"
                                      >
                                        Issued
                                      </button>
                                      <button
                                        className="issue-btn-return"
                                        onClick={() => openReturnModal(student, activeIssuedBook)}
                                        title="Return this book"
                                      >
                                        Return Book
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ============ RIGHT PANEL - ISSUE FORM ============ */}
      <div className={`issue-right-panel ${selectedStudent ? 'active' : 'empty'}`}>
        {selectedStudent ? (
          <>
            <div className="issue-right-header">
              <h3>Issue Book to Student</h3>
            </div>

            <div className="issue-student-info">
              <div className="issue-student-name">{selectedStudent.name || selectedStudent.studentName}</div>
              <div className="issue-student-roll">
                <span>{getStudentRoll(selectedStudent)}</span>
                {activeIssue && (
                  <span className={`issue-badge ${isOverdue ? 'badge-overdue' : 'badge-issued'}`}>
                    {isOverdue ? '⚠️ Book Issued' : 'Book Issued'}
                  </span>
                )}
              </div>
            </div>

            <div className="issue-form-group">
              <label>Select Book</label>
              <select 
                value={selectedBook ? (selectedBook._id || selectedBook.id) : ''}
                onChange={(e) => {
                  const book = books.find(b => String(b._id || b.id) === e.target.value);
                  setSelectedBook(book || null);
                }}
                className="issue-select"
                disabled={!!activeIssue}
              >
                <option value="">Choose a book...</option>
                {books
                  .filter(b => (b.count || 0) > 0)
                  .map(b => (
                    <option key={b._id || b.id} value={b._id || b.id}>
                      {b.title || b.name}
                    </option>
                  ))
                }
              </select>
            </div>

            <div className="issue-form-group">
              <label>Issue Date</label>
              <input 
                type="date" 
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="issue-input"
                disabled={!!activeIssue}
              />
            </div>

            <div className="issue-form-group">
              <label>Due Date (14 days from issue)</label>
              <input 
                type="date" 
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="issue-input"
                disabled={!!activeIssue}
              />
            </div>

            {activeIssue && isOverdue && (
              <div className="issue-overdue-section">
                <div className="issue-overdue-title">
                  <AlertTriangle size={18} />
                  Overdue Fine: {daysOverdue} days
                </div>
                <div className="issue-fine-amount">Fine Amount: {fineAmount} EduCoin</div>

                <div className="issue-qr-section">
                  <div className="issue-qr-header">
                    EduCoin Payment Required
                  </div>
                  <p style={{ fontSize: '13px', color: '#666', marginBottom: '16px' }}>
                    Scan QR Code to pay fine
                  </p>

                  {!showQRScanner ? (
                    <div className="issue-qr-placeholder">
                      <QrCode size={48} style={{ color: '#667eea' }} />
                      <p>QR Code for Payment</p>
                    </div>
                  ) : (
                    <div className="issue-qr-scanner">
                      <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px' }}>
                        📱 QR Scanner Active
                      </div>
                      <div style={{ fontSize: '12px', color: '#666' }}>
                        Point camera at student QR code
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: '16px', padding: '12px', background: '#f8f9fa', borderRadius: '6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>Fine Amount</div>
                    <div style={{ fontSize: '24px', fontWeight: '700', color: '#667eea' }}>{fineAmount} EduCoin</div>
                  </div>

                  <div className="issue-payment-actions">
                    {!showQRScanner ? (
                      <button 
                        className="issue-btn-scan"
                        onClick={() => setShowQRScanner(true)}
                      >
                        <QrCode size={18} /> Scan QR Code
                      </button>
                    ) : (
                      <>
                        <button 
                          className="issue-btn-secondary"
                          onClick={() => setShowQRScanner(false)}
                        >
                          Cancel
                        </button>
                        <button 
                          className="issue-btn-success"
                          onClick={() => {
                            alert('✅ Fine paid successfully!');
                            setShowQRScanner(false);
                          }}
                        >
                          ✓ Payment Complete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {!activeIssue && (
              <div className="issue-confirm-actions">
                <button 
                  className="issue-btn-cancel"
                  onClick={() => setSelectedStudent(null)}
                >
                  Cancel
                </button>
                <button 
                  className="issue-btn-confirm"
                  onClick={handleIssueBook}
                  disabled={issuing || !selectedBook}
                >
                  {issuing ? 'Issuing...' : 'Confirm Issue'}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="issue-right-empty">
            <div className="issue-empty-icon">📖</div>
            <p>Select a student from the left panel to issue a book</p>
          </div>
        )}
      </div>

      {/* ============ RETURN BOOK MODAL ============ */}
      {showReturnModal && returnStudent && returnIssuedBook && (
        <div className="issue-return-modal-overlay" onClick={closeReturnModal}>
          <div className="issue-return-modal" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="issue-return-modal-header">
              <h2>Return Book</h2>
              <button 
                className="issue-return-modal-close"
                onClick={closeReturnModal}
              >
                ✕
              </button>
            </div>

            {/* Content */}
            <div className="issue-return-modal-content">
              {/* Student Info */}
              <div className="issue-return-section">
                <h3>Student Information</h3>
                <div className="issue-return-row">
                  <span className="issue-return-label">Name:</span>
                  <span className="issue-return-value">{returnStudent.name || returnStudent.studentName}</span>
                </div>
                <div className="issue-return-row">
                  <span className="issue-return-label">Roll Number:</span>
                  <span className="issue-return-value">{getStudentRoll(returnStudent)}</span>
                </div>
              </div>

              {/* Book Info */}
              <div className="issue-return-section">
                <h3>Book Information</h3>
                <div className="issue-return-row">
                  <span className="issue-return-label">Book Name:</span>
                  <span className="issue-return-value">{returnIssuedBook.bookTitle}</span>
                </div>
                <div className="issue-return-row">
                  <span className="issue-return-label">Issue Date:</span>
                  <span className="issue-return-value">
                    {new Date(returnIssuedBook.issueDate).toLocaleDateString('en-GB')}
                  </span>
                </div>
                <div className="issue-return-row">
                  <span className="issue-return-label">Due Date:</span>
                  <span className="issue-return-value">
                    {new Date(returnIssuedBook.returnDate).toLocaleDateString('en-GB')}
                  </span>
                </div>
              </div>

              {/* Fine Calculation */}
              {getReturnDaysLate(returnIssuedBook) > 0 ? (
                <div className="issue-return-section issue-return-fine-section">
                  <div className="issue-return-warning">
                    <AlertTriangle size={20} />
                    <span>Overdue: {getReturnDaysLate(returnIssuedBook)} Days – Fine Required</span>
                  </div>

                  <div className="issue-return-fine-amount">
                    <span className="issue-return-label">Fine Amount:</span>
                    <span className="issue-return-fine-value">{getReturnFine(returnIssuedBook)} EduCoins</span>
                  </div>

                  {/* QR Scanner Section */}
                  <div className="issue-return-qr-section">
                    <div className="issue-return-qr-header">
                      <QrCode size={18} />
                      Student ID Card Barcode Scanner
                    </div>
                    <p className="issue-return-qr-desc">Scan student ID card to verify identity and process payment</p>

                    {!showBarcodeScanner ? (
                      <div className="issue-return-qr-placeholder">
                        <Camera size={48} style={{ color: '#667eea' }} />
                        <p>Ready to scan student ID card</p>
                      </div>
                    ) : (
                      <div className="issue-return-camera-scanner">
                        <div className="issue-return-camera-container">
                          <div className="issue-return-scanner-viewport">
                            <div id="library-return-scanner" className="issue-return-scanner-box" />
                            <div className="issue-return-scanner-overlay">
                              <div className={`issue-return-scanner-frame ${returnScanned ? 'success' : ''}`}>
                                <div className={`issue-return-scan-line ${scannerActive && !returnScanned ? 'animating' : ''}`} />
                                <div className="issue-return-scanner-hint">
                                  {returnScanned ? 'Scan complete. Review details below.' : (scannerMessage || 'Scanning student ID…')}
                                </div>
                              </div>
                            </div>
                          </div>

                          {!scannerActive && !returnScanned && (
                            <div className="issue-return-camera-loading">
                              <div className="issue-return-loading-spinner" />
                              <p>{scannerMessage || 'Opening scanner...'}</p>
                            </div>
                          )}
                        </div>

                        <div className="issue-return-camera-controls">
                          {scannerActive ? (
                            <button
                              className="issue-return-camera-close-btn"
                              onClick={closeScanner}
                            >
                              <X size={16} /> Close Scanner
                            </button>
                          ) : (
                            <button
                              className="issue-return-camera-open-btn"
                              onClick={startScanner}
                            >
                              <Camera size={16} /> Open Scanner
                            </button>
                          )}
                        </div>

                        {returnScanned && scannedStudentDetails ? (
                          <div className="issue-return-scan-success">
                            <div className="issue-return-verified-badge">✓ Verified</div>
                            <div className="issue-return-scan-details">
                              <div className="issue-return-detail-row">
                                <span className="issue-detail-label">Name:</span>
                                <span className="issue-detail-value">{scannedStudentDetails.student.name}</span>
                              </div>
                              <div className="issue-return-detail-row">
                                <span className="issue-detail-label">Roll:</span>
                                <span className="issue-detail-value">{scannedStudentDetails.roll}</span>
                              </div>
                              <div className="issue-return-detail-row">
                                <span className="issue-detail-label">Department:</span>
                                <span className="issue-detail-value">{scannedStudentDetails.student.department || 'N/A'}</span>
                              </div>
                              <div className="issue-return-detail-row">
                                <span className="issue-detail-label">Current Balance:</span>
                                <span className="issue-detail-value" style={{ color: '#667eea', fontWeight: '700' }}>
                                  {scannedStudentDetails.walletBalance} EduCoins
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="issue-return-manual-fallback">
                            <p className="issue-return-fallback-label">Or enter student ID manually:</p>
                            <div className="issue-return-scanner-input-wrapper">
                              <input
                                type="text"
                                value={barcodeInput}
                                onChange={(e) => setBarcodeInput(e.target.value)}
                                onKeyPress={(e) => {
                                  if (e.key === 'Enter') {
                                    handleManualBarcodeScan();
                                  }
                                }}
                                placeholder="Enter student roll number..."
                                autoFocus
                                className="issue-return-barcode-input"
                                disabled={scannerLoading}
                              />
                              <button
                                className="issue-return-scan-btn"
                                onClick={handleManualBarcodeScan}
                                disabled={scannerLoading}
                              >
                                {scannerLoading ? 'Scanning...' : 'Verify'}
                              </button>
                            </div>
                          </div>
                        )}

                        {scanError && (
                          <div className="issue-return-scan-error">
                            {scanError}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="issue-return-qr-amount">
                      <div className="issue-return-qr-amount-label">Total Fine to Deduct</div>
                      <div className="issue-return-qr-amount-value">{getReturnFine(returnIssuedBook)} EduCoins</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="issue-return-section issue-return-success-section">
                  <div className="issue-return-info-badge">
                    ✓ Returned on time – No fine
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="issue-return-modal-actions">
              <button 
                className="issue-return-btn-cancel"
                onClick={closeReturnModal}
                disabled={returningBook}
              >
                Cancel
              </button>

              {getReturnDaysLate(returnIssuedBook) > 0 ? (
                <>
                  {!showBarcodeScanner ? (
                    <button 
                      className="issue-return-btn-confirm"
                      onClick={() => {
                        setShowBarcodeScanner(true);
                        setScanError('');
                        setBarcodeInput('');
                      }}
                      disabled={returningBook}
                    >
                      <Camera size={16} /> Scan ID Card
                    </button>
                  ) : !returnScanned ? (
                    <button 
                      className="issue-return-btn-confirm"
                      disabled={true}
                      style={{ opacity: 0.6 }}
                    >
                      Waiting for scan...
                    </button>
                  ) : (
                    <button 
                      className="issue-return-btn-complete"
                      onClick={processReturnWithBarcodeScan}
                      disabled={returningBook}
                    >
                      {returningBook ? 'Processing...' : '✓ Complete Return & Deduct Fine'}
                    </button>
                  )}
                </>
              ) : (
                <button 
                  className="issue-return-btn-confirm"
                  onClick={handleReturnOnTime}
                  disabled={returningBook}
                >
                  {returningBook ? 'Returning...' : 'Confirm Return'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============ SUCCESS TRANSACTION POPUP ============ */}
      {showSuccessPopup && successTransaction && (
        <div className="issue-success-popup-overlay" onClick={() => setShowSuccessPopup(false)}>
          <div className="issue-success-popup" onClick={(e) => e.stopPropagation()}>
            <div className="issue-success-popup-header">
              <div className="issue-success-icon-large">✓</div>
              <h2>Book Returned Successfully!</h2>
            </div>

            <div className="issue-success-popup-content">
              <div className="issue-success-message">
                Book Returned Successfully – Transaction Recorded Successfully
              </div>

              <div className="issue-success-transaction-card">
                <div className="issue-success-section">
                  <h3>Student Information</h3>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Name:</span>
                    <span className="issue-success-value">{successTransaction.studentName}</span>
                  </div>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Roll Number:</span>
                    <span className="issue-success-value">{successTransaction.studentRoll}</span>
                  </div>
                </div>

                <div className="issue-success-section">
                  <h3>Book Details</h3>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Book Name:</span>
                    <span className="issue-success-value">{successTransaction.bookName}</span>
                  </div>
                </div>

                <div className="issue-success-section">
                  <h3>Fine Payment</h3>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Fine Amount Deducted:</span>
                    <span className="issue-success-value" style={{ color: '#ff6b6b', fontWeight: '700' }}>
                      {successTransaction.fineAmount} EduCoins
                    </span>
                  </div>
                </div>

                <div className="issue-success-section">
                  <h3>EduCoin Wallet Update</h3>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Previous Balance:</span>
                    <span className="issue-success-value">{successTransaction.previousBalance} EduCoins</span>
                  </div>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Fine Deducted:</span>
                    <span className="issue-success-value" style={{ color: '#ff6b6b' }}>-{successTransaction.fineAmount} EduCoins</span>
                  </div>
                  <div className="issue-success-row" style={{ borderTop: '2px solid #667eea', paddingTop: '12px', marginTop: '8px' }}>
                    <span className="issue-success-label" style={{ fontWeight: '700' }}>New Balance:</span>
                    <span className="issue-success-value" style={{ color: '#51cf66', fontWeight: '700', fontSize: '16px' }}>
                      {successTransaction.newBalance} EduCoins
                    </span>
                  </div>
                </div>

                <div className="issue-success-section">
                  <h3>Library Wallet Credit</h3>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Amount Credited:</span>
                    <span className="issue-success-value" style={{ color: '#51cf66', fontWeight: '700' }}>
                      +{successTransaction.fineAmount} EduCoins
                    </span>
                  </div>
                </div>

                <div className="issue-success-section">
                  <h3>Transaction Details</h3>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Transaction ID:</span>
                    <span className="issue-success-value issue-txn-id">{successTransaction.transactionId}</span>
                  </div>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Date & Time:</span>
                    <span className="issue-success-value">{successTransaction.timestamp}</span>
                  </div>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Status:</span>
                    <span className="issue-success-value" style={{ color: '#51cf66', fontWeight: '700' }}>
                      {successTransaction.paymentStatus || 'Success'}
                    </span>
                  </div>
                  <div className="issue-success-row">
                    <span className="issue-success-label">Fine Reason:</span>
                    <span className="issue-success-value">{successTransaction.fineReason || 'Overdue Return'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="issue-success-popup-actions">
              <button 
                className="issue-success-popup-btn"
                onClick={() => {
                  setShowSuccessPopup(false);
                  // Refresh data
                  window.location.reload();
                }}
              >
                Close & Refresh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
