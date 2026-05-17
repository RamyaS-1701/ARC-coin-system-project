import React from "react";
import AdminTransactionExplorer from "./AdminTransactionExplorer";

export default function StationeryTransactionsPage() {
  return (
    <AdminTransactionExplorer
      title="Stationery Transactions"
      description="Review stationery purchases and payment history."
      createdBy="stationary"
    />
  );
}