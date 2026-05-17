import React from "react";
import { CheckCircle, Copy, Share2 } from "lucide-react";
import "./DepositSuccess.css";

/**
 * DepositSuccess Component
 * ─────────────────────────
 * Shows success confirmation after deposit is processed
 */

export default function DepositSuccess({
  transactionId = "ADMN-1634567890123-ABC9XYZ",
  studentRoll = "CSE001",
  studentName = "John Doe",
  depositAmount = 500,
  educoinsAdded = 600,
  parentName = "Parent Name",
  onClose = () => {},
  onShare = () => {},
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(transactionId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="success-overlay">
      <div className="success-modal">
        {/* Success Header */}
        <div className="success-header">
          <div className="success-icon">
            <CheckCircle size={64} color="#10b981" strokeWidth={1.5} />
          </div>
          <h2>✅ Deposit Successful!</h2>
          <p className="success-subtitle">
            🎉 ₹{depositAmount.toLocaleString('en-IN')} has been converted to {educoinsAdded} EduCoins
          </p>
        </div>

        {/* Transaction Details */}
        <div className="transaction-details">
          <div className="detail-row">
            <span className="detail-label">Transaction ID</span>
            <div className="detail-value-with-copy">
              <code className="transaction-id">{transactionId}</code>
              <button
                className="copy-btn"
                onClick={handleCopy}
                title="Copy Transaction ID"
              >
                <Copy size={16} />
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
          </div>

          <div className="detail-row">
            <span className="detail-label">Student Name</span>
            <span className="detail-value">{studentName}</span>
          </div>

          <div className="detail-row">
            <span className="detail-label">Student Roll</span>
            <span className="detail-value">{studentRoll}</span>
          </div>

          <div className="detail-row">
            <span className="detail-label">Deposit Amount</span>
            <span className="detail-value">₹{depositAmount.toLocaleString('en-IN')}</span>
          </div>

          <div className="detail-row highlight">
            <span className="detail-label">EduCoins Available</span>
            <span className="detail-value-highlight">
              {educoinsAdded.toLocaleString('en-IN')} EduCoins
            </span>
          </div>

          <div className="detail-row">
            <span className="detail-label">Status</span>
            <span className="status-badge success">✔ Completed</span>
          </div>
        </div>

        {/* What's Next */}
        <div className="whats-next-section">
          <h3>Your child can now use EduCoins at:</h3>
          <div className="usage-grid">
            <div className="usage-card">
              <span className="usage-icon">🍽️</span>
              <span>Canteen</span>
            </div>
            <div className="usage-card">
              <span className="usage-icon">📚</span>
              <span>Library</span>
            </div>
            <div className="usage-card">
              <span className="usage-icon">📖</span>
              <span>Stationary</span>
            </div>
          </div>
        </div>

        {/* Important Notes */}
        <div className="important-notes">
          <h4>📝 Important Information:</h4>
          <ul>
            <li>✅ Wallet is now active with {educoinsAdded} EduCoins</li>
            <li>✅ All transactions are recorded on blockchain</li>
            <li>✅ Share student roll with your child</li>
            <li>✅ Track spending anytime from the parent portal</li>
            <li>✅ Bonuses awarded for attendance & good marks</li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="action-buttons">
          <button className="btn-secondary" onClick={onClose}>
            Close & Return
          </button>
          <button className="btn-primary" onClick={onShare}>
            <Share2 size={16} />
            Share Details
          </button>
        </div>

        {/* Footer Note */}
        <div className="footer-note">
          <p>
            Transaction successfully recorded in the system. Your child can start 
            using EduCoins immediately at the canteen, library, and stationary store.
          </p>
        </div>
      </div>
    </div>
  );
}
