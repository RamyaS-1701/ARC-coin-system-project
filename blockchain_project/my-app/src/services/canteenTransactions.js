const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

export async function saveCanteenTransaction(transaction) {
  try {
    const res = await fetch(`${API_BASE}/api/canteen/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(transaction)
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('Failed to save canteen transaction', err);
    return { success: false, error: err.message };
  }
}

export async function getCanteenTransactions(filters = {}) {
  try {
    const params = new URLSearchParams(filters);
    const res = await fetch(`${API_BASE}/api/canteen/transactions?${params}`);
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('Failed to fetch canteen transactions', err);
    return { success: false, error: err.message };
  }
}
