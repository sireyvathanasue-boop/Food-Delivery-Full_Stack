const db = require('../config/db');

const Order = {
  async create(userId, deliveryAddress, items) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const ids = items.map((i) => i.food_id);
      const [foods] = await conn.query(
        'SELECT id, name, price FROM foods WHERE is_available = 1 AND id IN (?)',
        [ids]
      );
      const foodMap = {};
      foods.forEach((f) => { foodMap[f.id] = f; });

      let total = 0;
      for (const item of items) {
        const food = foodMap[item.food_id];
        if (!food) {
          const err = new Error('Food item ' + item.food_id + ' is not available.');
          err.status = 400;
          throw err;
        }
        total += Number(food.price) * item.quantity;
      }

      const [order] = await conn.query(
        'INSERT INTO orders (user_id, total_price, delivery_address) VALUES (?, ?, ?)',
        [userId, total.toFixed(2), deliveryAddress]
      );
      for (const item of items) {
        const food = foodMap[item.food_id];
        await conn.query(
          'INSERT INTO order_items (order_id, food_id, food_name, quantity, unit_price) VALUES (?, ?, ?, ?, ?)',
          [order.insertId, food.id, food.name, item.quantity, food.price]
        );
      }
      await conn.commit();
      return { id: order.insertId, total_price: total.toFixed(2) };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async getBySeller(sellerId) {
    const [items] = await db.query(
      `SELECT oi.order_id, oi.food_name, oi.quantity, oi.unit_price
       FROM order_items oi JOIN foods f ON f.id = oi.food_id
       WHERE f.seller_id = ?`,
      [sellerId]
    );
    if (items.length === 0) return [];
    const orderIds = [...new Set(items.map((i) => i.order_id))];
    const [orders] = await db.query(
      `SELECT o.id, o.delivery_address, o.status, o.created_at, o.driver_id, d.name AS driver_name,
              u.name AS customer_name, u.phone AS customer_phone
       FROM orders o JOIN users u ON u.id = o.user_id
       LEFT JOIN users d ON d.id = o.driver_id
       WHERE o.id IN (?) ORDER BY o.created_at DESC`,
      [orderIds]
    );
    orders.forEach((o) => {
      o.items = items.filter((i) => i.order_id === o.id);
      o.seller_total = o.items.reduce((sum, i) => sum + Number(i.unit_price) * i.quantity, 0).toFixed(2);
    });
    return orders;
  },

  async sellerHasItemIn(orderId, sellerId) {
    const [rows] = await db.query(
      `SELECT oi.id FROM order_items oi JOIN foods f ON f.id = oi.food_id
       WHERE oi.order_id = ? AND f.seller_id = ? LIMIT 1`,
      [orderId, sellerId]
    );
    return rows.length > 0;
  },

  async updateStatus(orderId, status) {
    await db.query('UPDATE orders SET status = ? WHERE id = ?', [status, orderId]);
  },

  async cancelByCustomer(orderId, userId) {
    const [result] = await db.query(
      "UPDATE orders SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'pending' AND driver_id IS NULL",
      [orderId, userId]
    );
    return result.affectedRows;
  },

  async getSellerIds(orderId) {
    const [rows] = await db.query(
      'SELECT DISTINCT f.seller_id FROM order_items oi JOIN foods f ON f.id = oi.food_id WHERE oi.order_id = ?',
      [orderId]
    );
    return rows.map((r) => r.seller_id);
  },

  async getBasic(orderId) {
    const [rows] = await db.query('SELECT id, user_id, status, driver_id FROM orders WHERE id = ?', [orderId]);
    return rows[0];
  },

  async getForDriver(driverId, mode) {
    const where = mode === 'available' ? "o.status = 'ready' AND o.driver_id IS NULL" : 'o.driver_id = ?';
    const params = mode === 'available' ? [] : [driverId];
    const [orders] = await db.query(
      `SELECT o.id, o.total_price, o.delivery_address, o.status, o.created_at,
              u.name AS customer_name, u.phone AS customer_phone
       FROM orders o JOIN users u ON u.id = o.user_id
       WHERE ${where} ORDER BY o.created_at DESC`,
      params
    );
    if (orders.length === 0) return [];
    const [items] = await db.query(
      `SELECT oi.order_id, oi.food_name, oi.quantity, s.name AS seller_name
       FROM order_items oi
       LEFT JOIN foods f ON f.id = oi.food_id
       LEFT JOIN users s ON s.id = f.seller_id
       WHERE oi.order_id IN (?)`,
      [orders.map((o) => o.id)]
    );
    orders.forEach((o) => { o.items = items.filter((i) => i.order_id === o.id); });
    return orders;
  },

  async accept(orderId, driverId) {
    const [r] = await db.query(
      "UPDATE orders SET driver_id = ? WHERE id = ? AND status = 'ready' AND driver_id IS NULL",
      [driverId, orderId]
    );
    return r.affectedRows;
  },
  async driverUpdate(orderId, driverId, fromStatus, toStatus) {
    const [r] = await db.query(
      'UPDATE orders SET status = ? WHERE id = ? AND driver_id = ? AND status = ?',
      [toStatus, orderId, driverId, fromStatus]
    );
    return r.affectedRows;
  },

  async getByUser(userId) {
    const [orders] = await db.query(
      `SELECT o.id, o.total_price, o.delivery_address, o.status, o.created_at, d.name AS driver_name
       FROM orders o LEFT JOIN users d ON d.id = o.driver_id
       WHERE o.user_id = ? ORDER BY o.created_at DESC`,
      [userId]
    );
    if (orders.length === 0) return [];
    const [items] = await db.query(
      'SELECT order_id, food_name, quantity, unit_price FROM order_items WHERE order_id IN (?)',
      [orders.map((o) => o.id)]
    );
    orders.forEach((o) => { o.items = items.filter((i) => i.order_id === o.id); });
    return orders;
  }
};

module.exports = Order;
