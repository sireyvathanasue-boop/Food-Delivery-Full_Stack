const Notification = require('../models/notificationModel');

exports.list = async (req, res) => {
  try {
    const notifications = await Notification.getForUser(req.user.id);
    const unread = await Notification.countUnread(req.user.id);
    res.json({ unread, notifications });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};

exports.markAllRead = async (req, res) => {
  try {
    await Notification.markAllRead(req.user.id);
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
};
