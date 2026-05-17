import React from "react";
import AdminTransactionExplorer from "./AdminTransactionExplorer";

export default function StudentTransactionsPage() {
  return (
    <AdminTransactionExplorer
      title="Student Transactions"
      description="Review student reward, redemption, and wallet history across modules."
      allowAllSources
    />
  );
}