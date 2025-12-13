import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import adminRoutes from './server/routes/admin.js';

const app = express();
app.use(cors());
app.use(bodyParser.json());

app.use('/api/admin', adminRoutes);

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
