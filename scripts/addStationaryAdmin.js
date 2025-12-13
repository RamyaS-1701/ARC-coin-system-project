import mongoose from 'mongoose';

async function run() {
  const mongoUrl = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/admin';
  console.log('Connecting to', mongoUrl);
  await mongoose.connect(mongoUrl);
  const coll = mongoose.connection.collection('stationary');
  const admin = { id: 'sta001', password: 'dann', name: 'Stationary Admin', amount_credited: 0 };
  const res = await coll.updateOne({ id: admin.id }, { $set: admin }, { upsert: true });
  console.log('Upsert result:', res.result || res);
  const doc = await coll.findOne({ id: admin.id });
  console.log('Stationary admin document:', doc);
  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(1); });
