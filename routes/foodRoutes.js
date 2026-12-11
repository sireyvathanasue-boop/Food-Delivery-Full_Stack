const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const food = require('../controllers/foodController');

router.get('/', food.list);                                               
router.get('/mine', authenticate, requireRole('seller'), food.mine);      
router.post('/image', authenticate, requireRole('seller'), food.uploadImage);
router.post('/', authenticate, requireRole('seller'), food.create);
router.put('/:id', authenticate, requireRole('seller'), food.update);
router.delete('/:id', authenticate, requireRole('seller'), food.remove);

module.exports = router;
