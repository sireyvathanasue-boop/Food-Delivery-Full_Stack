const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const user = require('../controllers/userController');

router.get('/me', authenticate, user.getProfile);
router.put('/me', authenticate, user.updateProfile);

module.exports = router;
