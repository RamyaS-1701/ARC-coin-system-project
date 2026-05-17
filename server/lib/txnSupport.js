import mongoose from 'mongoose';

export default async function supportsTransactions() {
  try {
    if (!mongoose.connection || !mongoose.connection.db) return false;
    const admin = mongoose.connection.db.admin();
    // 'ismaster' works on older servers; 'hello' is newer, but 'ismaster' is widely supported
    const info = await admin.command({ ismaster: 1 });
    // Replica set will report a setName; mongos has msg='isdbgrid'
    return !!(info.setName || info.msg === 'isdbgrid');
  } catch (e) {
    return false;
  }
}
