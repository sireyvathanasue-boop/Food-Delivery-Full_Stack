const Order = require('../models/orderModel');
const User = require('../models/userModel');
const Notification = require('../models/notificationModel');

async function safeNotify(fn) {
  try { await fn(); } catch (err) { console.error('Notification failed:', err.message); }
}

exports.place = async (req, res) => {
  try {
    const { delivery_address, items } = req.body;
    if (!delivery_address || delivery_address.trim().length < 5) {
      return res.status(400).json({ message: 'Please enter a delivery address (at least 5 characters).' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Your order has no items.' });
    }
    const merged = {};
    for (const item of items) {
      const foodId = Number(item.food_id);
      const qty = Number(item.quantity);
      if (!Number.isInteger(foodId) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
        return res.status(400).json({ message: 'Each item needs a valid food_id and a quantity from 1 to 20.' });
      }
      merged[foodId] = (merged[foodId] || 0) + qty;
    }
    const cleanItems = Object.keys(merged).map((id) => ({ food_id: Number(id), quantity: Math.min(merged[id], 20) }));

    const order = await Order.create(req.user.id, delivery_address.trim(), cleanItems);
    await safeNotify(async () => {
      const customer = await User.findById(req.user.id);
      await Notification.createMany(await Order.getSellerIds(order.id), 'New order #' + order.id + ' from ' + customer.name + '.');
      await Notification.create(req.user.id, 'Your order #' + order.id + ' was placed successfully.');
    });
    res.status(201).json({ message: 'Order placed successfully.', order });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    console.error(err);
    res.status(500).json({ message: 'Server error while placing order.' });
  }
};

exports.myOrders = async (req, res) => {
  try {
    res.json(await Order.getByUser(req.user.id));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.cancel = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId < 1) {
      return res.status(400).json({ message: 'Invalid order id.' });
    }
    const changed = await Order.cancelByCustomer(orderId, req.user.id);
    if (!changed) {
      return res.status(400).json({ message: 'Only pending orders that have not been assigned to a driver can be cancelled.' });
    }
    await safeNotify(async () => {
      const sellerIds = await Order.getSellerIds(orderId);
      await Notification.createMany(sellerIds, 'Customer cancelled order #' + orderId + '.');
    });
    res.json({ message: 'Order cancelled successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error while cancelling order.' });
  }
};

exports.sellerOrders = async (req, res) => {
  try {
    res.json(await Order.getBySeller(req.user.id));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const status = req.body.status;
    if (!['pending', 'preparing', 'ready', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Sellers can set: pending, preparing, ready or cancelled.' });
    }
    if (!Number.isInteger(orderId) || !(await Order.sellerHasItemIn(orderId, req.user.id))) {
      return res.status(404).json({ message: 'Order not found for your shop.' });
    }
    const current = await Order.getBasic(orderId);
    if (current.driver_id) {
      return res.status(400).json({ message: 'A driver already took this order, so its status is now handled by the driver.' });
    }
    await Order.updateStatus(orderId, status);
    await safeNotify(async () => {
      await Notification.create(current.user_id, 'Your order #' + orderId + ' is now ' + status + '.');
      if (status === 'ready') {
        await Notification.createMany(await User.findIdsByRole('driver'), 'Order #' + orderId + ' is ready for delivery.');
      }
    });
    res.json({ message: 'Order status updated.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.driverAvailable = async (req, res) => {
  try {
    res.json(await Order.getForDriver(req.user.id, 'available'));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.driverMine = async (req, res) => {
  try {
    res.json(await Order.getForDriver(req.user.id, 'mine'));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.accept = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId)) return res.status(400).json({ message: 'Invalid order id.' });
    const changed = await Order.accept(orderId, req.user.id);
    if (!changed) {
      return res.status(409).json({ message: 'This order is no longer available (another driver may have taken it).' });
    }
    await safeNotify(async () => {
      const basic = await Order.getBasic(orderId);
      const driver = await User.findById(req.user.id);
      await Notification.create(basic.user_id, driver.name + ' accepted your order #' + orderId + ' for delivery.');
    });
    res.json({ message: 'Order accepted. Go pick it up!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.driverStatus = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const next = req.body.status;
    const steps = { on_the_way: 'ready', delivered: 'on_the_way' };
    if (!Number.isInteger(orderId) || !steps[next]) {
      return res.status(400).json({ message: 'Status must be on_the_way or delivered.' });
    }
    const changed = await Order.driverUpdate(orderId, req.user.id, steps[next], next);
    if (!changed) {
      return res.status(400).json({ message: 'You cannot set this status for this order right now.' });
    }
    await safeNotify(async () => {
      const basic = await Order.getBasic(orderId);
      const text = next === 'on_the_way' ? 'is on the way to you!' : 'was delivered. Enjoy your meal!';
      await Notification.create(basic.user_id, 'Your order #' + orderId + ' ' + text);
    });
    res.json({ message: 'Order status updated.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};
