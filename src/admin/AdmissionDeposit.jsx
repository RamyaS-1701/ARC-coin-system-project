import React, { useState } from "react";
import { AlertCircle, CheckCircle, ArrowRight } from "lucide-react";
import "./AdmissionDeposit.css";

/**
 * AdmissionDeposit Component
 * ─────────────────────────
 * Handles parent deposit intake during student admission
 * - Real-time INR to EduCoin conversion (1:1 ratio)
 * - Automatic welcome bonus (+100 coins)
 * - Summary confirmation
 * - Success messaging
 */

export default function AdmissionDeposit({
  studentName = "",
  studentRoll = "",
  parentName = "",
  depositAmount = "",
  onDepositChange = () => {},
  onParentNameChange = () => {},
  showPreview = false,
  isProcessing = false,
}) {
  const CONVERSION_RATE = 1; // 1 INR = 1 EduCoin
  const INITIAL_COINS = 50; // Default welcome bonus
  const MIN_DEPOSIT = 500;
  const MAX_DEPOSIT = 50000;

  // Calculate conversions
  const amount = parseFloat(depositAmount) || 0;
  const educoinsFromDeposit = Math.floor(amount * CONVERSION_RATE);
  const totalEducoins = INITIAL_COINS + educoinsFromDeposit;
  const isValidAmount = amount === 0 || (amount >= MIN_DEPOSIT && amount <= MAX_DEPOSIT);
  const hasDeposit = amount > 0;

  return (
    <div className="admission-deposit-container">
      {/* ═══════════════════════════════════════════════════════════ */}
      {/* SECTION 1: Welcome Message */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <div className="welcome-section">
        <div className="welcome-header">
          <span className="welcome-emoji">🎓</span>
          <h2>Welcome to EduCoin Wallet System</h2>
        </div>
        <p className="welcome-text">
          Your child's school wallet is now digital! Instead of collecting pocket money 
          throughout the year, make ONE deposit during admission and enjoy:
        </p>
        <ul className="welcome-benefits">
          <li>✅ No frequent money transfers</li>
          <li>✅ Digital tracking of spending</li>
          <li>✅ Bonuses for good attendance & marks</li>
          <li>✅ Transparent transaction history</li>
        </ul>
      </div>

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* SECTION 2: Deposit Input */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <div className="deposit-input-section">
        <h3 className="section-title">💵 Parent Pocket Money Deposit</h3>
        <p className="section-subtitle">
          How much would you like to deposit for your child's annual college expenses?
          <br />
          (Canteen, Library, Stationary)
        </p>

        <div className="input-group">
          <label htmlFor="depositAmount">Amount in Rupees</label>
          <div className="input-wrapper">
            <span className="currency">₹</span>
            <input
              id="depositAmount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="100000"
              placeholder="0.00"
              value={depositAmount}
              onChange={(e) => onDepositChange(e.target.value)}
              disabled={isProcessing}
              className={`amount-input ${!isValidAmount && hasDeposit ? "error" : ""}`}
            />
          </div>
          <p className="input-hint">
            📝 Note: Minimum ₹{MIN_DEPOSIT.toLocaleString('en-IN')} | 
            Maximum ₹{MAX_DEPOSIT.toLocaleString('en-IN')} per year
          </p>
          <p className="input-recommendation">
            💡 Recommended: ₹2,000 - ₹10,000 per year
          </p>
        </div>

        {/* Validation Error */}
        {!isValidAmount && hasDeposit && (
          <div className="error-message">
            <AlertCircle size={16} />
            <span>
              Amount must be between ₹{MIN_DEPOSIT} and ₹{MAX_DEPOSIT}
            </span>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* SECTION 3: Real-time Conversion Preview */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {hasDeposit && isValidAmount && (
        <div className="conversion-preview">
          <div className="conversion-header">
            <h3>🔄 Automatic Conversion</h3>
            <p>Your deposit will be automatically converted at a 1:1 ratio.</p>
          </div>

          <div className="conversion-display">
            <div className="conversion-left">
              <div className="conversion-amount">₹{amount.toLocaleString('en-IN')}</div>
              <div className="conversion-label">Deposit Amount</div>
            </div>

            <div className="conversion-arrow">
              <ArrowRight size={24} />
            </div>

            <div className="conversion-right">
              <div className="conversion-amount">{educoinsFromDeposit.toLocaleString('en-IN')}</div>
              <div className="conversion-label">EduCoins</div>
            </div>
          </div>

          <div className="conversion-formula">
            1 Rupee = 1 EduCoin
          </div>

          {/* Initial Coins */}
          <div className="bonus-section">
            <span className="bonus-emoji">✨</span>
            <div className="bonus-text">
              <strong>Initial Welcome Coins:</strong> +{INITIAL_COINS} EduCoins (Default for all students)
            </div>
          </div>

          {/* Total */}
          <div className="total-section">
            <h4>Total EduCoins Available</h4>
            <div className="total-amount">
              {totalEducoins.toLocaleString('en-IN')} EduCoins
            </div>
            <p className="total-breakdown">
              {INITIAL_COINS} (initial) + {educoinsFromDeposit.toLocaleString('en-IN')} (deposit) = {totalEducoins.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* SECTION 4: Parent Information (for confirmation) */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {hasDeposit && isValidAmount && (
        <div className="parent-info-section">
          <h3 className="section-title">👤 Parent/Guardian Information</h3>
          <div className="input-group">
            <label htmlFor="parentName">Parent Name</label>
            <input
              id="parentName"
              type="text"
              placeholder="Enter parent/guardian name"
              value={parentName}
              onChange={(e) => onParentNameChange(e.target.value)}
              disabled={isProcessing}
            />
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* SECTION 5: Summary Confirmation */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {hasDeposit && isValidAmount && (
        <div className="summary-section">
          <h3 className="section-title">📋 Admission Deposit Summary</h3>
          
          <div className="summary-grid">
            <div className="summary-row">
              <span className="summary-label">Student Name</span>
              <span className="summary-value">{studentName || "—"}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Student Roll</span>
              <span className="summary-value">{studentRoll || "—"}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Deposit Amount (₹)</span>
              <span className="summary-value">₹{amount.toLocaleString('en-IN')}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">Conversion Rate</span>
              <span className="summary-value">1 INR = 1 EduCoin</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">EduCoins from Deposit</span>
              <span className="summary-value">{educoinsFromDeposit.toLocaleString('en-IN')}</span>
            </div>
            <div className="summary-row highlight-row">
              <span className="summary-label">Initial Welcome Coins</span>
              <span className="summary-value-highlight">+{INITIAL_COINS}</span>
            </div>
            <div className="summary-row total-row">
              <span className="summary-label-bold">Total EduCoins After Deposit</span>
              <span className="summary-value-bold">{totalEducoins.toLocaleString('en-IN')} EduCoins</span>
            </div>
          </div>

          <div className="confirmation-note">
            <p>
              ✅ Once added, the student's wallet will be initialized with 
              <strong> {totalEducoins} EduCoins</strong> ({INITIAL_COINS} initial + {educoinsFromDeposit.toLocaleString('en-IN')} from deposit) available for spending at:
            </p>
            <ul>
              <li>🍽️ Canteen</li>
              <li>📚 Library</li>
              <li>📖 Stationary Store</li>
            </ul>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* Hidden field to pass deposit amount to parent form */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <input
        type="hidden"
        name="parentDepositAmount"
        value={depositAmount}
      />
    </div>
  );
}
