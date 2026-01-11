import React, { useEffect, useRef, useState } from "react";
import '../canteen/CanteenScanner.css';

// Contract (inputs/outputs):
// - Scans a barcode/QR code using the laptop camera and reads the string (e.g., "STU001").
// - Checks weekly scan limit (max 2 scans per Monday-Saturday week)
// - Looks up the document with id === scanned text in `students` collection.
// - Displays name and department
// - Shows a success message and allows user to confirm or scan again.

export default function StationaryScanner({ open, onClose, onScanned }) {
  const scannerRef = useRef(null);
  const scannerInstanceRef = useRef(null);
  const scannerStartingRef = useRef(false);
  const scanLockRef = useRef(false);
  const [student, setStudent] = useState(null);
  const [message, setMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [fetchedData, setFetchedData] = useState(null);
  const [weeklyLimitExceeded, setWeeklyLimitExceeded] = useState(false);

  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);
  const [apiStatus, setApiStatus] = useState({ base: API_BASE, last: null });
  
  if (import.meta.env.DEV) {
    console.debug("StationaryScanner API_BASE:", API_BASE);
  }

  function stopLeftoverStreams(container) {
    if (!container) return;
    const vids = container.querySelectorAll("video");
    vids.forEach((v) => {
      try {
        const s = v.srcObject;
        if (s && s.getTracks) {
          s.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch (er) {
              // ignore
            }
          });
        }
      } catch (er) {
        // ignore
      }
      try {
        v.remove();
      } catch (er) {
        // ignore
      }
    });
  }

  function closeScanner() {
    try {
      if (scannerInstanceRef.current) {
        try { scannerInstanceRef.current.clear(); } catch (e) { /* ignore */ }
        scannerInstanceRef.current = null;
      }
    } catch (e) { /* ignore */ }

    try {
      const container = document.getElementById('stationery-reader');
      stopLeftoverStreams(container);
      if (container) {
        try { container.innerHTML = ''; } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }

    setScanning(false);
    setScanSuccess(false);
    setIsProcessing(false);
    setWeeklyLimitExceeded(false);
    if (typeof onClose === 'function') {
      try { onClose(); } catch (e) { /* ignore */ }
    }
  }

  useEffect(() => {
    if (!open) return;
    startScanner();

    return () => {
      if (scannerInstanceRef.current) {
        try {
          scannerInstanceRef.current.clear();
        } catch (e) {
          // ignore
        }
      }
      const container = document.getElementById("stationery-reader");
      stopLeftoverStreams(container);
      setScanning(false);
    };
  }, [open]);

  async function startScanner() {
    if (scannerStartingRef.current) return;
    scannerStartingRef.current = true;

    setMessage("");
    setStudent(null);
    setIsProcessing(false);
    setScanning(true);
    setScanSuccess(false);
    setFetchedData(null);

    const config = { fps: 10, qrbox: { width: 300, height: 200 } };

    if (scannerInstanceRef.current) {
      try {
        await scannerInstanceRef.current.clear();
      } catch (e) {
        // ignore errors from clear
      }
      scannerInstanceRef.current = null;
    }

    if (typeof window.Html5QrcodeScanner === "undefined") {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "/node_modules/html5-qrcode/html5-qrcode.min.js";
          script.async = true;
          script.onload = () => resolve();
          script.onerror = (e) => reject(new Error("Failed to load html5-qrcode script"));
          document.head.appendChild(script);
        });
      } catch (err) {
        console.error("Failed to load html5-qrcode script:", err);
        setMessage("Failed to load scanner library — see console.");
        scannerStartingRef.current = false;
        return;
      }
    }

    const Html5QrcodeScanner = window.Html5QrcodeScanner;

    const container = document.getElementById("stationery-reader");
    if (container) {
      container.innerHTML = "";
      stopLeftoverStreams(container);
    }

    const html5QrcodeScanner = new Html5QrcodeScanner("stationery-reader", config, false);

    const onScanSuccess = async (decodedText, decodedResult) => {
      if (isProcessing || scanLockRef.current) return;
      
      scanLockRef.current = true;
      setIsProcessing(true);
      setMessage("Processing...");
      setWeeklyLimitExceeded(false);

      try {
        await html5QrcodeScanner.clear();
      } catch (e) {
        // ignore
      }

      try {
        const studentId = decodedText.trim();
        
        // 1. Check weekly scan limit FIRST
        let redeemRes;
        try {
          redeemRes = await fetch(`${API_BASE}/api/redeem-educoin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId, service: 'stationery' })
          });
        } catch (err) {
          setMessage('Network error. Please try again.');
          setIsProcessing(false);
          scanLockRef.current = false;
          return;
        }
        
        if (redeemRes.status === 403) {
          const data = await redeemRes.json();
          setWeeklyLimitExceeded(true);
          setMessage(data.message || 'Limit exceeded – weekly stationery scan limit reached. Please try again next week.');
          setStudent(null);
          setFetchedData(null);
          setIsProcessing(false);
          setScanning(false);
          setScanSuccess(false);
          scanLockRef.current = false;
          return;
        } else if (!redeemRes.ok) {
          setMessage('Redemption error. Please try again.');
          setIsProcessing(false);
          scanLockRef.current = false;
          return;
        }
        
        // 2. Fetch student details only if weekly limit check passes
        const url = `${API_BASE}/api/studentdetails/${encodeURIComponent(studentId)}`;
        let res;
        try {
          res = await fetch(url);
          setApiStatus({ base: API_BASE, last: res.status });
        } catch (fetchErr) {
          setApiStatus({ base: API_BASE, last: 'network-error' });
          throw fetchErr;
        }
        if (!res.ok) {
          if (res.status === 404) {
            setMessage(`No student found for id: ${studentId}`);
          } else {
            setMessage(`Server error (${res.status})`);
          }
          setTimeout(() => {
            setIsProcessing(false);
            scanLockRef.current = false;
            startScanner();
          }, 2000);
          return;
        }

        const data = await res.json();
        setApiStatus({ base: API_BASE, last: res.status });
        setFetchedData({
          id: studentId,
          name: data.name || "(no name)",
          department: data.department || "(no dept)",
          imageUrl: data.imageUrl || ''
        });

        setMessage("✅ Student loaded");
        setScanning(false);
        setScanSuccess(true);

        try {
          const container = document.getElementById("stationery-reader");
          stopLeftoverStreams(container);
        } catch (er) { /* ignore */ }

        if (typeof onScanned === 'function') {
          try { onScanned(studentId); } catch (e) { /* ignore */ }
        }

        setTimeout(() => {
          setStudent(fetchedData || { id: studentId, name: data.name || "(no name)", department: data.department || "(no dept)", imageUrl: data.imageUrl || '' });
          setScanSuccess(false);
          setFetchedData(null);
          setIsProcessing(false);
          scanLockRef.current = false;
        }, 750);
      } catch (err) {
        console.error(err);
        setMessage(err?.message || "Error processing scan. See console.");
        setTimeout(() => {
          setIsProcessing(false);
          scanLockRef.current = false;
          startScanner();
        }, 3000);
      }
    };

    const onScanFailure = (error) => {
      // silent failure
    };

    try {
      html5QrcodeScanner.render(onScanSuccess, onScanFailure);
      scannerInstanceRef.current = html5QrcodeScanner;
      scannerRef.current = html5QrcodeScanner;
    } catch (err) {
      console.error("Failed to render html5QrcodeScanner:", err);
      setMessage("Scanner initialization failed — see console.");
      if (container) {
        try {
          stopLeftoverStreams(container);
          container.innerHTML = "";
        } catch (er) {
          // ignore
        }
      }
      setScanning(false);
      scannerStartingRef.current = false;
      return;
    }

    scannerStartingRef.current = false;
  }
  return (
    <div className="flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-2xl">
        <div className="bg-white shadow-md rounded-lg p-4 text-center">
          <h2 className="text-lg font-semibold mb-3">Stationery Scanner</h2>
          <p className="text-sm text-gray-500 mb-4">Point your laptop camera at the student ID barcode or QR code.</p>
          <div className="mx-auto">
            <div className="scanner-viewport">
              <div id="stationery-reader" className="rounded-md overflow-hidden" />
              <div className="scanner-overlay">
                <div className="edge-overlay" />
                <div className={`scanner-frame ${scanSuccess ? 'success' : ''}`}>
                  <div className={`scan-line ${scanning && !scanSuccess ? 'animating' : ''}`} />
                  <div className="hint">{scanning && !scanSuccess ? 'Scanning...' : ''}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4">
            {message && (
              <div className={`text-sm ${weeklyLimitExceeded ? 'text-red-700 font-semibold' : 'text-green-700'}`}>
                {message}
              </div>
            )}
            <div className="mt-3">
              <button onClick={() => closeScanner()} className="px-3 py-1 border rounded">Close Scanner</button>
            </div>
          </div>
        </div>
        {student && (
          <div className="mt-4 p-4 bg-white rounded-lg shadow-md">
            <h3 className="text-md font-medium">Student Details</h3>
            {student.imageUrl && (
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
                <img
                  src={student.imageUrl}
                  alt="Student"
                  style={{ width: 90, height: 90, borderRadius: '50%', objectFit: 'cover', border: '2px solid #e5e7eb' }}
                />
              </div>
            )}
            <div className="mt-2 text-sm text-gray-700">
              <div><span className="font-semibold">ID:</span> {student.id}</div>
              <div><span className="font-semibold">Name:</span> {student.name}</div>
              <div><span className="font-semibold">Department:</span> {student.department}</div>
            </div>

            <div style={{ marginTop: 12 }}>
              <button
                onClick={() => {
                  setStudent(null);
                  setMessage('');
                  startScanner();
                }}
                className="mt-2 px-3 py-1 rounded bg-blue-600 text-white"
              >
                Scan Another
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
