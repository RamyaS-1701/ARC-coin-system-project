import mongoose from 'mongoose';

mongoose.connect('mongodb://localhost:27017/attendance', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

mongoose.connection.once('open', async () => {
  try {
    const attendanceColl = mongoose.connection.collection('attendance');
    
    // Create sample attendance records for student mca101
    const testAttendance = {
      date: new Date('2025-12-13'),
      department: 'MCA',
      semester: '2',
      section: 'B',
      subject: 'DBMS',
      startTime: '10:00 AM',
      endTime: '11:30 AM',
      markedBy: 'teacher001',
      attendanceList: [
        {
          roll: 'mca101',
          name: 'Ramya',
          email: 'sri@gmail.com',
          status: 'Present'
        },
        {
          roll: 'mca102',
          name: 'Veena',
          email: 'ram@gmail.com',
          status: 'Absent'
        }
      ]
    };

    const result = await attendanceColl.insertOne(testAttendance);
    console.log('✅ Created attendance record for DBMS:', result.insertedId);

    // Create another attendance record
    const testAttendance2 = {
      date: new Date('2025-12-12'),
      department: 'MCA',
      semester: '2',
      section: 'B',
      subject: 'Web Development',
      startTime: '02:00 PM',
      endTime: '03:30 PM',
      markedBy: 'teacher001',
      attendanceList: [
        {
          roll: 'mca101',
          name: 'Ramya',
          email: 'sri@gmail.com',
          status: 'Present'
        },
        {
          roll: 'mca102',
          name: 'Veena',
          email: 'ram@gmail.com',
          status: 'Present'
        }
      ]
    };

    const result2 = await attendanceColl.insertOne(testAttendance2);
    console.log('✅ Created attendance record for Web Development:', result2.insertedId);

    // Create one more
    const testAttendance3 = {
      date: new Date('2025-12-11'),
      department: 'MCA',
      semester: '2',
      section: 'B',
      subject: 'Data Structures',
      startTime: '11:00 AM',
      endTime: '12:30 PM',
      markedBy: 'teacher001',
      attendanceList: [
        {
          roll: 'mca101',
          name: 'Ramya',
          email: 'sri@gmail.com',
          status: 'Present'
        },
        {
          roll: 'mca103',
          name: 'Raj',
          email: 'raj@gmail.com',
          status: 'Absent'
        }
      ]
    };

    const result3 = await attendanceColl.insertOne(testAttendance3);
    console.log('✅ Created attendance record for Data Structures:', result3.insertedId);

    console.log('\n📊 Summary:');
    console.log('✅ Created 3 attendance records');
    console.log('✅ Student mca101 (Ramya) marked Present in all 3 classes');
    console.log('✅ Should earn +3 EduCoins from class attendance');
    console.log('\nNow refresh the student dashboard to see the attendance rewards!');

    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
});
