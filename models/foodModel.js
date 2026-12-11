const db = require('../config/db');

const BASE_SELECT = `
  SELECT f.id, f.name, f.description, f.price, f.image_url, f.is_available,
         f.category_id, c.name AS category_name, f.seller_id, u.name AS seller_name,
         (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.food_id = f.id) AS total_sold
  FROM foods f
  JOIN categories c ON c.id = f.category_id
  JOIN users u ON u.id = f.seller_id`;

const Food = {
  async getAll({ categoryId, search, popular }) {
    let sql = BASE_SELECT + ' WHERE f.is_available = 1';
    const params = [];
    if (categoryId) { sql += ' AND f.category_id = ?'; params.push(categoryId); }
    if (search) { sql += ' AND f.name LIKE ?'; params.push('%' + search + '%'); }
    if (popular) sql += ' HAVING total_sold > 0 ORDER BY total_sold DESC, f.created_at DESC LIMIT 8';
    else sql += ' ORDER BY f.created_at DESC';
    const [rows] = await db.query(sql, params);
    return rows;
  },
  async getBySeller(sellerId) {
    const [rows] = await db.query(BASE_SELECT + ' WHERE f.seller_id = ? ORDER BY f.created_at DESC', [sellerId]);
    return rows;
  },
  async getById(id) {
    const [rows] = await db.query(BASE_SELECT + ' WHERE f.id = ?', [id]);
    return rows[0];
  },
  async create(sellerId, d) {
    const [result] = await db.query(
      'INSERT INTO foods (seller_id, category_id, name, description, price, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [sellerId, d.category_id, d.name, d.description, d.price, d.image_url, d.is_available]
    );
    return result.insertId;
  },
  async update(id, d) {
    await db.query(
      'UPDATE foods SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?, is_available = ? WHERE id = ?',
      [d.category_id, d.name, d.description, d.price, d.image_url, d.is_available, id]
    );
  },
  async remove(id) {
    await db.query('DELETE FROM foods WHERE id = ?', [id]);
  }
};

module.exports = Food;
