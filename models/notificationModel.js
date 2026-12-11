const db = require('../config/db');

const Notification = {
  async create(userId, message) {
    await db.query('INSERT INTO notifications (user_id, message) VALUES (?, ?)', [userId, message]);
  },
  async createMany(userIds, message) {
    if (!userIds || userIds.length === 0) return;
    await db.query('INSERT INTO notifications (user_id, message) VALUES ?', [userIds.map((id) => [id, message])]);
  },
  async getForUser(userId) {
    const [rows] = await db.query(
      'SELECT id, message, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30',
      [userId]
    );
    return rows;
  },
  async countUnread(userId) {
    const [rows] = await db.query('SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND is_read = 0', [userId]);
    return rows[0].total;
  },
  async markAllRead(userId) {
    await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [userId]);
  }
};

module.exports = Notification;
