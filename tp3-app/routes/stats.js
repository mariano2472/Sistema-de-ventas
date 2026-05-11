const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const { getStats } = require('../controllers/controllers');

router.use(authMiddleware);
router.get('/', getStats);

module.exports = router;
