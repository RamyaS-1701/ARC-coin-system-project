import React from "react";
import AdminTransactionExplorer from "./AdminTransactionExplorer";

export default function LibraryTransactionsPage() {
  return (
    <AdminTransactionExplorer
      title="Library Transactions"
      description="Review library issue, return, and penalty transactions."
      createdBy="library"
    />
  );
}