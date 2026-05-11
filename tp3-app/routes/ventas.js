const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const {
  registrarVenta, getVentas, getVentaById, anularVenta,
} = require('../controllers/controllers');

router.use(authMiddleware);

router.get('/',        getVentas);
router.get('/:id',     getVentaById);
router.post('/',       registrarVenta);
router.put('/:id/anular', anularVenta);

module.exports = router;
