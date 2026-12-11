// Optional: adds a fake demo seller and sample foods so the menu is not empty.
// Run with:  npm run seed   (safe to run more than once)
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./db');

const SELLER_EMAIL = 'demo.seller@example.test';

const foods = [
  ['Burgers', 'Classic Beef Burger', 'Juicy beef patty, cheddar, lettuce and tomato in a toasted bun.', 6.5, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600'],
  ['Burgers', 'Crispy Chicken Burger', 'Crunchy chicken fillet with mayo and pickles.', 5.9, 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?w=600'],
  ['Pizza', 'Margherita Pizza', 'Tomato sauce, mozzarella and fresh basil.', 8.0, 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=600'],
  ['Pizza', 'Pepperoni Pizza', 'Loaded with pepperoni and melted cheese.', 9.5, 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600'],
  ['Asian', 'Chicken Fried Rice', 'Wok-fried rice with egg, vegetables and chicken.', 4.5, 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600'],
  ['Asian', 'Beef Noodle Soup', 'Warm broth, rice noodles, tender beef and herbs.', 5.5, 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600'],
  ['Desserts', 'Chocolate Lava Cake', 'Warm chocolate cake with a molten centre.', 3.8, 'https://images.unsplash.com/photo-1624353365286-3f8d62daad51?w=600'],
  ['Drinks', 'Iced Lemon Tea', 'Fresh brewed tea with lemon and ice.', 2.0, 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600']
];

async function addDemoDriver() {
  const email = 'demo.driver@example.test';
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (rows.length === 0) {
    const hash = await bcrypt.hash('Driver123', 10);
    await pool.query("INSERT INTO users (name, email, password, role) VALUES ('Demo Driver', ?, ?, 'driver')", [email, hash]);
    console.log('Demo driver created: ' + email + ' / Driver123');
  }
}

async function run() {
  await addDemoDriver();
  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [SELLER_EMAIL]);
  if (existing.length > 0) {
    console.log('Demo data already exists. Nothing to do.');
    return;
  }
  const hash = await bcrypt.hash('Seller123', 10);
  const [user] = await pool.query(
    "INSERT INTO users (name, email, password, role) VALUES ('Demo Kitchen', ?, ?, 'seller')",
    [SELLER_EMAIL, hash]
  );
  for (const [category, name, description, price, image] of foods) {
    const [cat] = await pool.query('SELECT id FROM categories WHERE name = ?', [category]);
    if (cat.length === 0) continue;
    await pool.query(
      'INSERT INTO foods (seller_id, category_id, name, description, price, image_url) VALUES (?, ?, ?, ?, ?, ?)',
      [user.insertId, cat[0].id, name, description, price, image]
    );
  }
  console.log('Demo seller created: ' + SELLER_EMAIL + ' / Seller123');
  console.log('Sample foods added.');
}

run()
  .catch((err) => console.error('Seed failed:', err.message))
  .finally(() => pool.end());
