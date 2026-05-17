import React, { useEffect, useRef, useState } from "react";
import './CanteenScanner.css';

// Contract (inputs/outputs):
// - Scans a barcode/QR code using the laptop camera and reads the string (e.g., "STU001").
// - Checks weekly scan limit (max 2 scans per Monday-Saturday week)
// - Looks up the document with id === scanned text in `students` collection.
// - Displays name and department, calls deductEducoins(studentId) to decrement coins.
// - Shows a success message and auto-clears after 5 seconds to allow next scan.

export default function CanteenScanner({ open, onClose }) {
  const scannerRef = useRef(null);
  const scannerInstanceRef = useRef(null);
  const scannerStartingRef = useRef(false);
  const scanLockRef = useRef(false); // Lock to prevent duplicate scans during processing
  const [student, setStudent] = useState(null);
  const [message, setMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [fetchedData, setFetchedData] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [weeklyLimitExceeded, setWeeklyLimitExceeded] = useState(false); // Flag to track if limit was exceeded

  // API base: prefer explicit env var. In dev force localhost:5000 to avoid
  // accidental routing to the Vite server port.
  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);
  const CANTEEN_ID = import.meta.env.VITE_CANTEEN_ID || 'can001';
  const [apiStatus, setApiStatus] = useState({ base: API_BASE, last: null });
  // Log for quick verification in browser console
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug("CanteenScanner API_BASE:", API_BASE);
  }

  // Helper to stop any leftover media streams inside a container element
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

  // Close scanner safely: clear instance, stop streams, and notify parent via onClose
  function closeScanner() {
    try {
      if (scannerInstanceRef.current) {
        try { scannerInstanceRef.current.clear(); } catch (e) { /* ignore */ }
        scannerInstanceRef.current = null;
      }
    } catch (e) { /* ignore */ }

    try {
      const container = document.getElementById('canteen-reader');
      stopLeftoverStreams(container);
      if (container) {
        try { container.innerHTML = ''; } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }

    setScanning(false);
    setScanSuccess(false);
    setIsProcessing(false);
    setWeeklyLimitExceeded(false); // Reset weekly limit flag when closing
    if (typeof onClose === 'function') {
      try { onClose(); } catch (e) { /* ignore */ }
    }
  }

  useEffect(() => {
    // Start scanner only when explicitly requested by the parent via the `open` prop.
    if (!open) return;
    startScanner();

    return () => {
      // cleanup
      if (scannerInstanceRef.current) {
        try {
          scannerInstanceRef.current.clear();
        } catch (e) {
          // ignore
        }
      }
      // also stop any leftover video streams in the container
      const container = document.getElementById("canteen-reader");
      stopLeftoverStreams(container);
      setScanning(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function startScanner() {
    // Prevent concurrent starts which can open multiple camera previews
    if (scannerStartingRef.current) return;
    scannerStartingRef.current = true;

  setMessage("");
  setStudent(null);
  setIsProcessing(false);
  setScanning(true);
  setScanSuccess(false);
  setFetchedData(null);

    const config = { fps: 10, qrbox: { width: 300, height: 200 } };

    // If a previous instance exists, clear it first (await to let it remove DOM)
    if (scannerInstanceRef.current) {
      try {
        // clear() may remove DOM nodes; await to ensure it's done before we re-create
        await scannerInstanceRef.current.clear();
      } catch (e) {
        // ignore errors from clear
      }
      scannerInstanceRef.current = null;
    }

    // (leftover streams will be stopped using the component-scoped helper)

    // Dynamically import html5-qrcode so Vite doesn't attempt to statically
    // resolve it during server-side analysis. This also ensures the module is
    // only loaded in the browser runtime.
    // Some html5-qrcode distributions expect bundled third-party deps (ZXing)
    // to be available. Loading the UMD/minified bundle via a script tag makes
    // sure all globals and third-party pieces are initialized correctly in
    // the browser runtime. We load it from the dev server's node_modules path.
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

    // Ensure container is present and empty to avoid DOM removeChild issues inside
    // the library when it manipulates children.
    const container = document.getElementById("canteen-reader");
    if (container) {
      container.innerHTML = "";
      // defensively stop any leftover media streams
      stopLeftoverStreams(container);
    }

  const html5QrcodeScanner = new Html5QrcodeScanner("canteen-reader", config, false);

    const onScanSuccess = async (decodedText, decodedResult) => {
      // Prevent duplicate scans: lock the scan process during the entire flow
      if (isProcessing || scanLockRef.current) return;
      
      scanLockRef.current = true; // Acquire lock
      setIsProcessing(true);
      setMessage("Processing...");
      setWeeklyLimitExceeded(false);

      // Stop scanner UI while processing
      try {
        await html5QrcodeScanner.clear();
      } catch (e) {
        // ignore
      }

      try {
        const studentId = decodedText.trim();
        
        // 1. Check weekly scan limit FIRST - before loading any student details
        // This prevents the system from progressing further if limit is reached
        let redeemRes;
        try {
          redeemRes = await fetch(`${API_BASE}/api/redeem-educoin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId, service: 'canteen' })
          });
        } catch (err) {
          setMessage('Network error. Please try again.');
          setIsProcessing(false);
          scanLockRef.current = false;
          return;
        }
        
        // Check if weekly limit (2 scans) has been reached
        if (redeemRes.status === 403) {
          const data = await redeemRes.json();
          // Weekly limit exceeded - block everything
          setWeeklyLimitExceeded(true);
          setMessage(data.message || 'Limit exceeded – weekly scan limit reached. Please try again next week.');
          setStudent(null);
          setFetchedData(null);
          setIsProcessing(false);
          setScanning(false);
          setScanSuccess(false);
          scanLockRef.current = false;
          // Keep scanner closed and don't restart - user must manually open again
          return;
        } else if (!redeemRes.ok) {
          setMessage('Redemption error. Please try again.');
          setIsProcessing(false);
          scanLockRef.current = false;
          return;
        }
        
        // 2. Only if weekly limit check passes, proceed to fetch student details
        // This ensures we only load details if the scan is allowed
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
        // Hold fetched data; show success highlight first then display details, include imageUrl
        const coinsVal = typeof data.coins === 'number' ? data.coins : Number(data.coins || 0);
        const wallet_balance = typeof data.wallet_balance === 'number' ? data.wallet_balance : Number(data.wallet_balance || 0);
        const totalCoins = (typeof data.totalCoins === 'number') ? data.totalCoins : (coinsVal + wallet_balance);
        setFetchedData({
          id: studentId,
          name: data.name || "(no name)",
          department: data.department || "(no dept)",
          coins: coinsVal,
          wallet_balance,
          totalCoins,
          imageUrl: data.imageUrl || ''
        });

        setMessage("✅ Student loaded");
        setScanning(false);
        setScanSuccess(true);

        // stop camera/media streams
        try {
          const container = document.getElementById("canteen-reader");
          stopLeftoverStreams(container);
        } catch (er) { /* ignore */ }

        // after brief highlight show details and keep scanner closed
        setTimeout(() => {
          setStudent(fetchedData || { id: studentId, name: data.name || "(no name)", department: data.department || "(no dept)", coins: (data.coins || 0), wallet_balance: (data.wallet_balance || 0), totalCoins: ((data.totalCoins) || ((data.coins||0) + (data.wallet_balance||0))), imageUrl: data.imageUrl || '' });
          setScanSuccess(false);
          setFetchedData(null);
          setIsProcessing(false);
          // Release lock after details are displayed
          scanLockRef.current = false;
          // do not auto-restart the scanner; parent should open again if needed
        }, 750);
      } catch (err) {
        console.error(err);
        // Differentiate network/backend errors from scanner errors
        setMessage(err?.message || "Error processing scan. See console.");
        setTimeout(() => {
          setIsProcessing(false);
          scanLockRef.current = false;
          startScanner();
        }, 3000);
      }
    };

    const onScanFailure = (error) => {
      // called for each failed scan attempt — we don't need to spam the UI
      // console.debug("scan failure", error);
    };

    try {
      html5QrcodeScanner.render(onScanSuccess, onScanFailure);
      scannerInstanceRef.current = html5QrcodeScanner;
      scannerRef.current = html5QrcodeScanner;
    } catch (err) {
      console.error("Failed to render html5QrcodeScanner:", err);
      setMessage("Scanner initialization failed — see console.");
      // As a fallback, ensure container is emptied so subsequent attempts start fresh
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

    // Mark that starting is complete
    scannerStartingRef.current = false;
  }

  // No local DB ops here; the backend handles DB lookups. If you later want
  // the frontend to trigger coin deduction, call a POST/PUT endpoint here.

  return (
    <div className="flex flex-col items-center justify-center p-6">
      {/* DEV-only API debug removed per request */}
      <div className="w-full max-w-2xl">
        <div className="bg-white shadow-md rounded-lg p-4 text-center">
          <h2 className="text-lg font-semibold mb-3">Canteen Scanner</h2>
          <p className="text-sm text-gray-500 mb-4">Point your laptop camera at the student ID barcode or QR code.</p>

          <div className="mx-auto">
            <div className="scanner-viewport">
              <div id="canteen-reader" className="rounded-md overflow-hidden" />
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
              <div><span className="font-semibold">Balance:</span> {typeof student.totalCoins === 'number' ? student.totalCoins : ((student.coins || 0) + (student.wallet_balance || 0))} educoins</div>
            </div>

            <div style={{ marginTop: 12 }}>
              <label style={{ display: 'block', fontSize: 13, marginBottom: 6 }}>Amount to charge (EduCoins)</label>
              <input type="number" min="1" value={paymentAmount} onChange={(e) => setPaymentAmount(Number(e.target.value || 0))} className="border rounded p-2 w-40" disabled={weeklyLimitExceeded} />
              <div style={{ marginTop: 10 }}>
                {/* Two-step confirmation: only deduct on button click */}
                {/* Disable payment button if weekly limit was exceeded */}
                <button
                  disabled={isProcessing || !paymentAmount || paymentAmount <= 0 || weeklyLimitExceeded}
                  onClick={async () => {
                    if (!window.confirm('Are you sure you want to confirm this payment?')) return;
                    try {
                      setIsProcessing(true);
                      setMessage('Processing payment...');
                      const url = `${API_BASE}/api/studentdetails/${encodeURIComponent(student.id)}/deduct`;
                      const res = await fetch(url, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          totalAmount: paymentAmount,
                          discountAmount: paymentAmount,
                          items: [{ itemName: 'Canteen payment', quantity: 1, price: Number(paymentAmount) }],
                          canteenId: CANTEEN_ID
                        })
                      });
                      if (!res.ok) {
                        const js = await res.json().catch(()=>({ message: 'Payment failed' }));
                        setMessage(js.message || 'Payment failed');
                        setIsProcessing(false);
                        return;
                      }
                      const js = await res.json();
                      const newTotal = (typeof js.totalCoins === 'number') ? js.totalCoins : ((typeof js.coins === 'number' ? js.coins : 0) + (typeof js.wallet_balance === 'number' ? js.wallet_balance : 0));
                      setMessage(`✅ Educoins deducted. New balance: ${newTotal}`);
                      // update local student balances when available
                      setStudent(prev => {
                        if (!prev) return prev;
                        return {
                          ...prev,
                          coins: (typeof js.coins === 'number') ? js.coins : prev.coins,
                          wallet_balance: (typeof js.wallet_balance === 'number') ? js.wallet_balance : prev.wallet_balance,
                          totalCoins: newTotal
                        };
                      });
                      try { localStorage.setItem('educoin:canteenTransactionUpdated', Date.now().toString()); } catch (e) { }
                      try { window.dispatchEvent(new Event('educoinCanteenTransactionUpdated')); } catch (e) { }
                      try {
                        const updatedStudentPayload = { coins: js.coins, roll: student.id };
                        if (student?._id) updatedStudentPayload._id = student._id;
                        window.dispatchEvent(new CustomEvent('studentUpdated', { detail: { student: updatedStudentPayload } }));
                      } catch (e) { }
                      // auto-close after short delay
                      setTimeout(() => { setStudent(null); setMessage(''); closeScanner(); setIsProcessing(false); setPaymentAmount(0); setWeeklyLimitExceeded(false); }, 1500);
                    } catch (e) {
                      console.error('Payment error', e);
                      setMessage('Payment failed');
                      setIsProcessing(false);
                    }
                  }}
                  className={`mt-2 px-3 py-1 rounded ${isProcessing || weeklyLimitExceeded ? 'bg-gray-300 text-gray-600' : 'bg-blue-600 text-white'}`}
                  title={weeklyLimitExceeded ? 'Weekly scan limit reached' : 'Confirm this payment'}
                >
                  {isProcessing ? 'Processing...' : `Confirm Payment`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
