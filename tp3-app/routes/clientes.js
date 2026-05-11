const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const {
  getClientes, getClienteById, createCliente, updateCliente, deleteCliente,
} = require('../controllers/controllers');

router.use(authMiddleware);

router.get('/',       getClientes);
router.get('/:id',    getClienteById);
router.post('/',      createCliente);
router.put('/:id',    updateCliente);
router.delete('/:id', deleteCliente);

module.exports = router;
