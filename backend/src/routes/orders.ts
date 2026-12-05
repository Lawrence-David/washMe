import { Router } from 'express';
import { getOrders, getOrderStats, getOrder, createOrder, updateOrder } from '../controllers/orders';
import { validate } from '../middleware/validate';
import { idParams } from '../validators/common';
import { createOrderBody, updateOrderBody, orderListQuery } from '../validators/order';

const router = Router();

router.get('/', validate({ query: orderListQuery }), getOrders);
router.get('/stats', getOrderStats); // must come before /:id
router.get('/:id', validate({ params: idParams }), getOrder);
router.post('/', validate({ body: createOrderBody }), createOrder);
router.put('/:id', validate({ params: idParams, body: updateOrderBody }), updateOrder);
// No DELETE: orders are kept for the records. A mistaken or unwanted order is cancelled instead.

export default router;
