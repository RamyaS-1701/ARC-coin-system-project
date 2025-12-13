import connectDB from '../config/db.js';
import LibraryLogin from '../models/LibraryLogin.js';

const run = async () => {
  await connectDB();
  try {
    const existing = await LibraryLogin.findOne({ staffId: 'lib001' });
    if (existing) {
      console.log('Library user already exists:', existing.staffId);
      process.exit(0);
    }
    const u = new LibraryLogin({ staffId: 'lib001', password: 'secret123', name: 'Demo Librarian' });
    await u.save();
    console.log('Created library user:', u.staffId, 'password: secret123');
    process.exit(0);
  } catch (err) {
    console.error('Error seeding user:', err);
    process.exit(1);
  }
};

run();
