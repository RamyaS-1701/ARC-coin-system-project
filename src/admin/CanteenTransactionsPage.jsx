import React from "react";
import AdminTransactionExplorer from "./AdminTransactionExplorer";

export default function CanteenTransactionsPage() {
  return (
    <AdminTransactionExplorer
      title="Canteen Transactions"
      description="Review canteen credit and debit activity recorded by the admin ledger."
      createdBy="canteen"
    />
  );
}