import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import './AddBooks.css';
import { getApiBaseUrl } from '../utils/apiBase';

export default function AddBooks() {
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);
  const [toast, setToast] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const API_BASE = useMemo(() => getApiBaseUrl(), []);
  const [apiBase, setApiBase] = useState(API_BASE);
  const [syncing, setSyncing] = useState(false);

  const [form, setForm] = useState({ title: '', author: '', category: 'Fiction', id: '', count: 1 });
  const [editing, setEditing] = useState(null);
  const [showModal, setShowModal] = useState(false);

  const categories = ['Fiction', 'Science', 'History', 'Technical', 'Biography', 'General'];

  useEffect(() => { fetchBooks(); }, []);

  // Try to fetch from apiBase; if fails, try fallback ports (5001).
  async function fetchBooks() {
    const candidates = [apiBase, 'http://localhost:5000', 'http://localhost:5001'];
    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/api/library/books`);
        if (!res.ok) {
          // try next
          continue;
        }
        const data = await res.json();
        if (data && data.success) {
          setApiBase(base);
          setBooks(data.books || []);
          return;
        }
      } catch (e) {
        // ignore and try next
        continue;
      }
    }
    console.error('fetchBooks error: no API endpoint responded');
    setBooks([]);
  }

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  function resetForm() {
    setForm({ title: '', author: '', category: 'Fiction', id: '', count: 1 });
    setEditing(null);
    setShowModal(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const payload = { title: form.title, author: form.author, category: form.category, id: form.id || undefined, count: Number(form.count || 0) };
      let res, data;
      if (editing) {
  const ref = editing._id || editing.id;
  res = await fetch(`${apiBase}/api/library/books/${ref}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`Update failed: ${res.status} ${txt}`);
        }
        data = await res.json();
        showToast('Book updated successfully!');
      } else {
  res = await fetch(`${apiBase}/api/library/books`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`Create failed: ${res.status} ${txt}`);
        }
        data = await res.json();
        showToast('Book added successfully!');
      }

      // Refresh list from server to reflect server-assigned ids and ordering
      await fetchBooks();
      resetForm();
    } catch (err) {
      console.error('submit error', err);
      alert(err.message || 'Could not save book');
    }
  }

  function openEdit(b) {
    setEditing(b);
    setForm({ title: b.title || '', author: b.author || '', category: b.category || 'General', id: b.id || '', count: b.count || 0 });
    setShowModal(true);
  }

  async function handleDelete(b) {
    const ok = window.confirm(`Delete "${b.title}"? This cannot be undone.`);
    if (!ok) return;
    try {
  const ref = b._id || b.id;
  const res = await fetch(`${apiBase}/api/library/books/${ref}`, { method: 'DELETE' });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Delete failed: ${res.status} ${txt}`);
      }
      showToast('Book deleted');
      await fetchBooks();
    } catch (err) {
      console.error('delete error', err);
      alert(err.message || 'Could not delete book');
    }
  }

  async function syncToServer() {
    if (!books || books.length === 0) { showToast('No books to sync'); return; }
    if (syncing) return;
    setSyncing(true);
    let success = 0, failed = 0;
    const updated = [...books];
    for (let i = 0; i < books.length; i++) {
      const b = books[i];
      try {
        const payload = { title: b.title, author: b.author, category: b.category, id: b.id, count: b.count };
        const res = await fetch(`${API_BASE}/api/library/books`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const data = await res.json();
        if (!res.ok) {
          failed++;
          console.error('sync error', data);
        } else {
          success++;
          // store DB id if returned
          const dbId = data?.book?._id || data?.book?.id;
          updated[i] = { ...b, _dbId: dbId };
        }
      } catch (e) {
        failed++;
        console.error('sync exception', e);
      }
    }
    setBooks(updated);
    saveToStorage(updated);
    setSyncing(false);
    showToast(`Sync complete: ${success} succeeded, ${failed} failed`);
  }

  // derive filtered books based on selectedCategory
  const filteredBooks = selectedCategory === 'All' ? books : books.filter(b => String(b.category || 'General') === String(selectedCategory));

  return (
    <div className="addbooks-page min-h-screen flex items-start justify-center p-6">
      <div className="w-full max-w-4xl addbooks-container">
        <div className="flex items-center justify-between mb-4">
          <div>
            <button onClick={() => navigate('/library')} className="text-sm text-gray-600 hover:underline">← Back to Library Dashboard</button>
          </div>
        </div>

        <h1 className="text-2xl font-extrabold text-center mb-4">Add New Book</h1>

  <div className="bg-white rounded-2xl shadow-md p-6 mb-6 addbooks-card">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">📕 Book Title</label>
              <input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Enter book title" className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">✍️ Author Name</label>
              <input required value={form.author} onChange={e => setForm(f => ({ ...f, author: e.target.value }))} placeholder="Author name" className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">🧾 Category / Genre</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2">
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">🔢 Book ID / ISBN</label>
              <input value={form.id} onChange={e => setForm(f => ({ ...f, id: e.target.value }))} placeholder="Optional ISBN or internal ID" className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">🏷️ Quantity Available</label>
              <input type="number" min="0" value={form.count} onChange={e => setForm(f => ({ ...f, count: Number(e.target.value) }))} className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
            </div>

            <div className="col-span-1 sm:col-span-2 flex justify-end">
              <button type="submit" className="bg-purple-600 hover:bg-purple-700 text-white font-semibold px-6 py-2 rounded-lg shadow">{editing ? 'Update Book' : 'Add Book'}</button>
            </div>
          </form>
        </div>

        <div className="bg-white rounded-2xl shadow-md p-4 books-card">
          <div className="table-toolbar mb-3">
            <h2 className="text-lg font-semibold">Books</h2>
            <div className="filter-container">
              <label className="filter-label">Filter by Category 📚</label>
              <select className="filter-select" value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
                <option value="All">All</option>
                {/* prefer a fixed order for main categories then any others from stored books */}
                <option value="Fiction">Fiction</option>
                <option value="Non-Fiction">Non-Fiction</option>
                <option value="Science">Science</option>
                <option value="History">History</option>
                <option value="Technical">Technical</option>
                <option value="Biography">Biography</option>
                <option value="General">General</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Book Title</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Author</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Category</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Quantity</th>
                  <th className="px-4 py-2 text-right text-sm font-medium text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {filteredBooks.map((b, idx) => {
                  const key = b._id || b.id || b._localId || `${b.title}-${b.author}-${idx}`;
                  return (
                    <tr key={key}>
                    <td className="px-4 py-2 text-sm">{b.title}</td>
                    <td className="px-4 py-2 text-sm">{b.author}</td>
                    <td className="px-4 py-2 text-sm">{b.category}</td>
                    <td className="px-4 py-2 text-sm">{b.count}</td>
                    <td className="px-4 py-2 text-sm text-right">
                      <button onClick={() => openEdit(b)} className="mr-2 text-sm text-blue-600 hover:underline">✏️ Edit</button>
                      <button onClick={() => handleDelete(b)} className="text-sm text-red-600 hover:underline">🗑️ Delete</button>
                    </td>
                    </tr>
                  );
                })}
                {filteredBooks.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-500">No books found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Simple modal-like edit (using same form) */}
        {showModal && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30">
            <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold mb-2">Edit Book</h3>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Book Title</label>
                  <input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Author</label>
                  <input required value={form.author} onChange={e => setForm(f => ({ ...f, author: e.target.value }))} className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => { resetForm(); }} className="px-4 py-2 rounded bg-gray-200">Cancel</button>
                  <button type="submit" className="px-4 py-2 rounded bg-purple-600 text-white">Save</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {toast && (
          <div className="fixed right-6 bottom-6 bg-green-500 text-white px-4 py-2 rounded shadow">{toast}</div>
        )}
      </div>
    </div>
  );
}
