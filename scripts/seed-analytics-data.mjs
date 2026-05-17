#!/usr/bin/env node

import { MongoClient } from 'mongodb';

const MONGODB_URI = 'mongodb://localhost:27017/attendance_blockchain';

async function seedAnalyticsData() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    await client.connect();
    console.log('Connected to MongoDB');
    
    const db = client.db('attendance_blockchain');
    
    // Clear existing collections
    await db.collection('students').deleteMany({});
    await db.collection('transactions').deleteMany({});
    await db.collection('attendancerewards').deleteMany({});
    await db.collection('parentdeposits').deleteMany({});
    await db.collection('educoinrequests').deleteMany({});
    console.log('Cleared existing data');
    
    // Create sample students
    const students = [];
    const departments = ['CSE', 'ECE', 'Mechanical', 'Civil', 'Electrical'];
    for (let i = 1; i <= 20; i++) {
      students.push({
        _id: i.toString(),
        roll: `CS${String(i).padStart(3, '0')}`,
        name: `Student ${i}`,
        dept: departments[Math.floor(Math.random() * departments.length)],
        status: 'active',
        coins: Math.floor(Math.random() * 1000),
        wallet_balance: Math.floor(Math.random() * 5000)
      });
    }
    await db.collection('students').insertMany(students);
    console.log(`Created ${students.length} students`);
    
    // Create sample transactions (past 6 months)
    const transactions = [];
    const services = ['canteen', 'library', 'stationery'];
    const now = new Date();
    
    for (let month = 5; month >= 0; month--) {
      for (let i = 0; i < 15; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - month, Math.floor(Math.random() * 28) + 1);
        transactions.push({
          _id: Math.random().toString(36).substring(7),
          studentRoll: students[Math.floor(Math.random() * students.length)].roll,
          studentId: Math.floor(Math.random() * students.length) + 1,
          debitAmount: Math.floor(Math.random() * 100) + 10,
          description: `${services[Math.floor(Math.random() * services.length)]} purchase`,
          createdBy: services[Math.floor(Math.random() * services.length)],
          timestamp: date,
          department: departments[Math.floor(Math.random() * departments.length)]
        });
      }
    }
    await db.collection('transactions').insertMany(transactions);
    console.log(`Created ${transactions.length} transactions`);
    
    // Create sample attendance rewards
    const rewards = [];
    for (let month = 5; month >= 0; month--) {
      for (let i = 0; i < 10; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - month, Math.floor(Math.random() * 28) + 1);
        rewards.push({
          _id: Math.random().toString(36).substring(7),
          studentRoll: students[Math.floor(Math.random() * students.length)].roll,
          studentId: Math.floor(Math.random() * students.length) + 1,
          rewardAmount: Math.floor(Math.random() * 50) + 20,
          subject: ['Mathematics', 'Physics', 'Chemistry'][Math.floor(Math.random() * 3)],
          wasRewarded: true,
          attendanceDate: date
        });
      }
    }
    await db.collection('attendancerewards').insertMany(rewards);
    console.log(`Created ${rewards.length} attendance rewards`);
    
    // Create sample parent deposits
    const deposits = [];
    for (let month = 5; month >= 0; month--) {
      for (let i = 0; i < 8; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - month, Math.floor(Math.random() * 28) + 1);
        deposits.push({
          _id: Math.random().toString(36).substring(7),
          studentRoll: students[Math.floor(Math.random() * students.length)].roll,
          studentId: Math.floor(Math.random() * students.length) + 1,
          educoins_added: Math.floor(Math.random() * 200) + 50,
          amount_in_inr: Math.floor(Math.random() * 1000) + 100,
          status: 'confirmed',
          timestamp: date
        });
      }
    }
    await db.collection('parentdeposits').insertMany(deposits);
    console.log(`Created ${deposits.length} parent deposits`);
    
    // Create sample event rewards
    const eventRewards = [];
    for (let month = 5; month >= 0; month--) {
      for (let i = 0; i < 5; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() - month, Math.floor(Math.random() * 28) + 1);
        eventRewards.push({
          _id: Math.random().toString(36).substring(7),
          studentId: Math.floor(Math.random() * students.length) + 1,
          educoinAmount: Math.floor(Math.random() * 100) + 25,
          eventName: ['Hackathon', 'Seminar', 'Workshop', 'Cultural Event'][Math.floor(Math.random() * 4)],
          status: 'Confirmed',
          createdAt: date
        });
      }
    }
    await db.collection('educoinrequests').insertMany(eventRewards);
    console.log(`Created ${eventRewards.length} event rewards`);
    
    console.log('\n✓ Sample data seeded successfully!');
    console.log('You can now view analytics on the Admin Dashboard.');
    
  } catch (error) {
    console.error('Error seeding data:', error.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

seedAnalyticsData();
