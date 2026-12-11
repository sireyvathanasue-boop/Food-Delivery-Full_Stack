const db = require('../config/db');

const User = {
  async create({ name, email, password, role, phone, address }) {
    const [result] = await db.query(
      'INSERT INTO users (name, email, password, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
      [name, email, password, role, phone || null, address || null]
    );
    return result.insertId;
  },
  async findByEmail(email) {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0];
  },
  async findById(id) {
    const [rows] = await db.query(
      'SELECT id, name, email, role, phone, address, created_at FROM users WHERE id = ?',
      [id]
    );
    return rows[0];
  },
  async findIdsByRole(role) {
    const [rows] = await db.query('SELECT id FROM users WHERE role = ?', [role]);
    return rows.map((r) => r.id);
  },
  async updateProfile(id, { name, phone, address }) {
    await db.query('UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?', [
      name, phone || null, address || null, id
    ]);
  }
};

module.exports = User;
