import mongoose from 'mongoose';

mongoose.connect('mongodb://localhost:27017/attendance', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

mongoose.connection.once('open', async () => {
  try {
    const Block = mongoose.connection.collection('blocks');
    
    console.log('\n📊 Checking Library Penalty Blocks...\n');
    
    const studentBlocks = await Block.find({ type: 'library-penalty-student' })
      .sort({ createdAt: -1 })
      .limit(10)
      .toArray();
    
    console.log(`✅ Found ${studentBlocks.length} library-penalty-student blocks:`);
    studentBlocks.forEach((b, i) => {
      console.log(`\n[${i+1}] studentId: ${b.studentId}, amount: ${b.amount}`);
      console.log(`    txId: ${b.transactionId}`);
      console.log(`    roll: ${b.payload?.studentRoll}`);
      console.log(`    bookName: ${b.payload?.bookName}`);
    });
    
    const libraryBlocks = await Block.find({ type: 'library-penalty-library' })
      .sort({ createdAt: -1 })
      .limit(10)
      .toArray();
    
    console.log(`\n\n✅ Found ${libraryBlocks.length} library-penalty-library blocks:`);
    libraryBlocks.forEach((b, i) => {
      console.log(`\n[${i+1}] studentId: ${b.studentId}, amount: ${b.amount}`);
      console.log(`    txId: ${b.transactionId}`);
      console.log(`    roll: ${b.payload?.studentRoll}`);
      console.log(`    bookName: ${b.payload?.bookName}`);
    });
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
});
