const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const notification = require('../controllers/notificationController');

router.get('/', authenticate, notification.list);
router.put('/read-all', authenticate, notification.markAllRead);

module.exports = router;
