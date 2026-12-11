require('dotenv').config();
const path = require('path');
const express = require('express');
const db = require('./config/db');

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET in .env file. Copy .env.example to .env first.');
  process.exit(1);
}

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '3mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/foods', require('./routes/foodRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found.' }));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'The image is too big. Maximum is 2 MB.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body.' });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server.' });
});

app.listen(PORT, async () => {
  console.log('Server running at http://localhost:' + PORT);
  try {
    await db.query('SELECT 1');
    console.log('MySQL connected.');
  } catch (err) {
    console.error('MySQL connection FAILED: ' + err.message);
    console.error('Check your .env file and that MySQL is running.');
  }
});
