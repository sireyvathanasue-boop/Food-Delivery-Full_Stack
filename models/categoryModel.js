const db = require('../config/db');

const Category = {
  async getAll() {
    const [rows] = await db.query('SELECT id, name FROM categories ORDER BY name');
    return rows;
  },
  async findById(id) {
    const [rows] = await db.query('SELECT id, name FROM categories WHERE id = ?', [id]);
    return rows[0];
  }
};

module.exports = Category;
