import connectDB from '../config/db.js';
import Book from '../models/Book.js';

(async function seed() {
  await connectDB();

  const books = [
    { id: 'B1762060580194', title: 'sku', author: 'skjdn', category: 'Technical', count: 1 },
    { id: 'B1762060579972', title: 'sku', author: 'skjdn', category: 'Technical', count: 1 },
    { id: 'B1762060579801', title: 'sku', author: 'skjdn', category: 'Technical', count: 1 },
    { id: 'B1762060579147', title: 'sku', author: 'skjdn', category: 'Technical', count: 1 },
    { id: 'B1762060578164', title: 'sku', author: 'skjdn', category: 'Technical', count: 1 },
    { id: 'B1762060576479', title: 'sku', author: 'skjdn', category: 'Technical', count: 1 }
  ];

  try {
    for (const b of books) {
      const now = new Date();
      const doc = {
        id: b.id,
        title: b.title,
        author: b.author,
        category: b.category || 'General',
        publisher: b.publisher || '',
        count: typeof b.count === 'number' ? b.count : Number(b.count || 0),
        dueCost: typeof b.dueCost === 'number' ? b.dueCost : 0,
        addedAt: b.addedAt ? new Date(b.addedAt) : now,
      };

      const res = await Book.findOneAndUpdate({ id: doc.id }, { $set: doc }, { upsert: true, new: true });
      console.log('Upserted book:', res.id || res._id);
    }

    console.log('✅ Book seeding complete');
  } catch (err) {
    console.error('❌ Error seeding books:', err);
  } finally {
    // close mongoose connection
    try { await (await import('mongoose')).default.connection.close(); } catch (e) {}
    process.exit(0);
  }
})();
