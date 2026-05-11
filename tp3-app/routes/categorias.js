const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const { getCategorias } = require('../controllers/controllers');

router.use(authMiddleware);
router.get('/', getCategorias);

module.exports = router;
