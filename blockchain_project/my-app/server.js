const express = require('express');
const bodyParser = require('body-parser');
const { MongoClient } = require('mongodb');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const uri = 'mongodb://localhost:27017'; // Change if your MongoDB is remote
const dbName = 'admin';

app.post('/api/admin/login', async (req, res) => {
  const { adminId, password } = req.body;
  let client;
  try {
    client = await MongoClient.connect(uri, { useUnifiedTopology: true });
    const db = client.db(dbName);
    const collection = db.collection('adminlogin');
    const admin = await collection.findOne({ adminId, password });
    if (admin) {
      res.json({ success: true });
    } else {
      res.json({ success: false });
    }
  } catch (err) {
    res.status(500).json({ success: false, error: 'Database error' });
  } finally {
    if (client) client.close();
  }
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
