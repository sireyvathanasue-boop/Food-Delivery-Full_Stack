const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const order = require('../controllers/orderController');

router.post('/', authenticate, requireRole('customer'), order.place);
router.get('/my', authenticate, requireRole('customer'), order.myOrders);
router.put('/:id/cancel', authenticate, requireRole('customer'), order.cancel);

router.get('/seller', authenticate, requireRole('seller'), order.sellerOrders);
router.put('/:id/status', authenticate, requireRole('seller'), order.updateStatus);

router.get('/driver/available', authenticate, requireRole('driver'), order.driverAvailable);
router.get('/driver/mine', authenticate, requireRole('driver'), order.driverMine);
router.put('/:id/accept', authenticate, requireRole('driver'), order.accept);
router.put('/:id/driver-status', authenticate, requireRole('driver'), order.driverStatus);

module.exports = router;
