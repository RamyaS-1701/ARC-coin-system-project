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

  const [form, setForm] = useState({ title: '', author: '', category: 'Fiction', id: '', count: 1 });
  const [editing, setEditing] = useState(null);
  const [showModal, setShowModal] = useState(false);

  const categories = ['Fiction', 'Science', 'History', 'Technical', 'Biography', 'General'];

  useEffect(() => { fetchBooks(); }, []);

  async function fetchBooks() {
    const candidates = [apiBase, 'http://localhost:5000', 'http://localhost:5001'];
    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/api/library/books`);
        if (!res.ok) continue;
        const data = await res.json();
        if (data && data.success) {
          setApiBase(base);
          setBooks(data.books || []);
          return;
        }
      } catch (e) {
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
        if (!res.ok) throw new Error(`Update failed: ${res.status}`);
        data = await res.json();
        showToast('Book updated successfully!');
      } else {
        res = await fetch(`${apiBase}/api/library/books`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) throw new Error(`Create failed: ${res.status}`);
        data = await res.json();
        showToast('Book added successfully!');
      }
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
      if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
      showToast('Book deleted');
      await fetchBooks();
    } catch (err) {
      console.error('delete error', err);
      alert(err.message || 'Could not delete book');
    }
  }

  const filteredBooks = selectedCategory === 'All' ? books : books.filter(b => String(b.category || 'General') === String(selectedCategory));

  return (
    <div className="addbooks-page">
      <div className="addbooks-container">
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => navigate('/library')} className="text-sm text-gray-600 hover:underline">
            ← Back to Library Dashboard
          </button>
        </div>

        <div className="three-column-layout">
          {/* LEFT SIDEBAR - Book Categories */}
          <div className="sidebar-left">
            <div className="book-block">
              <div className="book-cover">
                <div className="book-icon">📚</div>
              </div>
              <div className="book-info">
                <h3 className="book-title">Fiction</h3>
                <p className="book-count">{books.filter(b => b.category === 'Fiction').length} Books</p>
              </div>
            </div>

            <div className="book-block">
              <div className="book-cover science">
                <div className="book-icon">🔬</div>
              </div>
              <div className="book-info">
                <h3 className="book-title">Science</h3>
                <p className="book-count">{books.filter(b => b.category === 'Science').length} Books</p>
              </div>
            </div>

            <div className="book-block">
              <div className="book-cover history">
                <div className="book-icon">📜</div>
              </div>
              <div className="book-info">
                <h3 className="book-title">History</h3>
                <p className="book-count">{books.filter(b => b.category === 'History').length} Books</p>
              </div>
            </div>

            <div className="stats-block">
              <div className="stat-item">
                <div className="stat-number">{books.length}</div>
                <div className="stat-label">Total Books</div>
              </div>
              <div className="stat-item">
                <div className="stat-number">{categories.length}</div>
                <div className="stat-label">Categories</div>
              </div>
            </div>
          </div>

          {/* CENTER CONTENT */}
          <div className="center-content">
            <h1>Add New Book</h1>

            <div className="addbooks-card">
              <form onSubmit={handleSubmit}>
                <div className="field">
                  <label><span>📕</span> Book Title</label>
                  <input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Enter book title" type="text" />
                </div>

                <div className="field">
                  <label><span>✍️</span> Author Name</label>
                  <input required value={form.author} onChange={e => setForm(f => ({ ...f, author: e.target.value }))} placeholder="Author name" type="text" />
                </div>

                <div className="field">
                  <label><span>🧾</span> Category / Genre</label>
                  <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                <div className="field">
                  <label><span>🔢</span> Book ID / ISBN</label>
                  <input value={form.id} onChange={e => setForm(f => ({ ...f, id: e.target.value }))} placeholder="Optional ISBN or internal ID" type="text" />
                </div>

                <div className="field">
                  <label><span>🏷️</span> Quantity Available</label>
                  <input type="number" min="0" value={form.count} onChange={e => setForm(f => ({ ...f, count: Number(e.target.value) }))} />
                </div>

                <button type="submit" className="btn-add">{editing ? 'Update Book' : 'Add Book'}</button>
              </form>
            </div>

            <div className="books-card">
              <div className="table-toolbar">
                <h2>Books</h2>
                <div className="filter-container">
                  <label className="filter-label">Filter by Category 📚</label>
                  <select className="filter-select" value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
                    <option value="All">All</option>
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

              <table>
                <thead>
                  <tr>
                    <th>Book Title</th>
                    <th>Author</th>
                    <th>Category</th>
                    <th>Quantity</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBooks.map((b, idx) => {
                    const key = b._id || b.id || b._localId || `${b.title}-${b.author}-${idx}`;
                    return (
                      <tr key={key}>
                        <td>{b.title}</td>
                        <td>{b.author}</td>
                        <td>{b.category}</td>
                        <td>{b.count}</td>
                        <td>
                          <button onClick={() => openEdit(b)} className="btn-edit">✏️ Edit</button>
                          <button onClick={() => handleDelete(b)} className="btn-delete">🗑️ Delete</button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredBooks.length === 0 && (
                    <tr><td colSpan={5} style={{textAlign: 'center', padding: '20px'}}>No books found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT SIDEBAR - More Book Categories */}
          <div className="sidebar-right">
            <div className="book-block">
              <div className="book-cover technical">
                <div className="book-icon">⚙️</div>
              </div>
              <div className="book-info">
                <h3 className="book-title">Technical</h3>
                <p className="book-count">{books.filter(b => b.category === 'Technical').length} Books</p>
              </div>
            </div>

            <div className="book-block">
              <div className="book-cover biography">
                <div className="book-icon">👤</div>
              </div>
              <div className="book-info">
                <h3 className="book-title">Biography</h3>
                <p className="book-count">{books.filter(b => b.category === 'Biography').length} Books</p>
              </div>
            </div>

            <div className="book-block">
              <div className="book-cover general">
                <div className="book-icon">📖</div>
              </div>
              <div className="book-info">
                <h3 className="book-title">General</h3>
                <p className="book-count">{books.filter(b => b.category === 'General').length} Books</p>
              </div>
            </div>

            <div className="recent-block">
              <h3 className="recent-title">Recent Additions</h3>
              <div className="recent-list">
                {books.length > 0 ? (
                  books.slice(-3).reverse().map((b, idx) => (
                    <div key={idx} className="recent-item">
                      <div className="recent-icon">📕</div>
                      <div className="recent-text">
                        <p className="recent-book-title">{b.title}</p>
                        <p className="recent-book-author">{b.author}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p style={{textAlign: 'center', color: '#cbd5e1', fontSize: '0.875rem'}}>No books added yet</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Edit Modal */}
        {showModal && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black bg-opacity-30">
            <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold mb-4">Edit Book</h3>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Book Title</label>
                  <input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} type="text" className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Author</label>
                  <input required value={form.author} onChange={e => setForm(f => ({ ...f, author: e.target.value }))} type="text" className="mt-1 block w-full rounded-md border-gray-200 shadow-sm p-2" />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => resetForm()} className="px-4 py-2 rounded bg-gray-200">Cancel</button>
                  <button type="submit" className="px-4 py-2 rounded bg-purple-600 text-white">Save</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="fixed right-6 bottom-6 bg-green-500 text-white px-4 py-2 rounded shadow">{toast}</div>
        )}
      </div>
    </div>
  );
}
