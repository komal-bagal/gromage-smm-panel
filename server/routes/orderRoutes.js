const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");

const {
  createOrder,
  createResellerOrder,
  syncOrderProviderStatus,
  requestOrderRefill,
  cancelOrder,
  getAllOrders,
  getMyOrders,
  getOrderById,
  getOrderStatusLogs,
  updateOrderStatus,
  deleteOrder,
} = require("../controllers/orderController");

// ======================================================
// ORDER LIST
// Admin/staff: all orders
// Customer: own orders
// ======================================================

router.get("/", authenticate, (req, res, next) => {
  const role = req.user?.role;

  if (role === "admin" || role === "staff") {
    return getAllOrders(req, res, next);
  }

  return getMyOrders(req, res, next);
});

// Customer's own orders
router.get("/my", authenticate, getMyOrders);

// ======================================================
// ORDER CREATION
// ======================================================

router.post("/", authenticate, (req, res, next) => {
  if (req.body && Array.isArray(req.body.orders)) {
    return res.status(501).json({
      success: false,
      message:
        "Mass order creation is temporarily unavailable pending wallet-safe implementation",
    });
  }

  return createOrder(req, res, next);
});

// Reseller order creation
router.post("/reseller", authenticate, createResellerOrder);

// Explicit mass-order endpoint
router.post("/mass", authenticate, (req, res) => {
  return res.status(501).json({
    success: false,
    message:
      "Mass order creation is temporarily unavailable pending wallet-safe implementation",
  });
});

// ======================================================
// ORDER OPERATIONS
// ======================================================

// Provider status synchronization
router.post(
  "/:orderId/sync",
  authenticate,
  syncOrderProviderStatus
);

// Refill request
router.post(
  "/:orderId/refill",
  authenticate,
  requestOrderRefill
);

// Cancellation and wallet/reseller refund
router.post(
  "/:orderId/cancel",
  authenticate,
  cancelOrder
);

// Order status history
router.get(
  "/:orderId/logs",
  authenticate,
  getOrderStatusLogs
);

// Order details
router.get(
  "/:orderId",
  authenticate,
  getOrderById
);

// Admin/staff status update
router.patch(
  "/:orderId/status",
  authenticate,
  updateOrderStatus
);

// Admin/staff order deletion
router.delete(
  "/:orderId",
  authenticate,
  deleteOrder
);

module.exports = router;