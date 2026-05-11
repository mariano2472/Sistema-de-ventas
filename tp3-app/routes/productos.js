const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const {
  getProductos, getProductoById,
  createProducto, updateProducto, deleteProducto,
  getCategorias,
} = require('../controllers/controllers');

router.use(authMiddleware);

router.get('/',           getProductos);
router.get('/:id',        getProductoById);
router.post('/',          createProducto);
router.put('/:id',        updateProducto);
router.delete('/:id',     deleteProducto);

module.exports = router;
