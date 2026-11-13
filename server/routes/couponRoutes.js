
const express = require("express");

const {
  getCoupons,
  getCouponById,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  validateCouponForOrder,
} = require("../controllers/couponController");

const { getCouponUsage } = require("../services/couponService");

const {
  authenticate,
  authorizeAdmin,
} = require("../middleware/authMiddleware");

const router = express.Router();

// =====================================================
// VALIDATE COUPON
// AUTHENTICATED USERS
// =====================================================

router.post(
  "/validate",
  authenticate,
  validateCouponForOrder
);

// =====================================================
// GET COUPON USAGE
// ADMIN ONLY
// Keep before /:id
// =====================================================

router.get(
  "/usage",
  authenticate,
  authorizeAdmin,
  async (req, res) => {
    try {
      const usage = await getCouponUsage({
        couponId: req.query.couponId,
        userId: req.query.userId,
        orderId: req.query.orderId,
      });

      return res.status(200).json({
        success: true,
        count: usage.length,
        data: usage,
      });
    } catch (error) {
      console.error("GET COUPON USAGE ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to get coupon usage",
      });
    }
  }
);

// =====================================================
// CREATE COUPON
// ADMIN ONLY
// =====================================================

router.post(
  "/",
  authenticate,
  authorizeAdmin,
  createCoupon
);

// =====================================================
// GET ALL COUPONS
// ADMIN ONLY
// =====================================================

router.get(
  "/",
  authenticate,
  authorizeAdmin,
  getCoupons
);

// =====================================================
// GET COUPON BY ID
// ADMIN ONLY
// =====================================================

router.get(
  "/:id",
  authenticate,
  authorizeAdmin,
  getCouponById
);

// =====================================================
// UPDATE COUPON
// ADMIN ONLY
// =====================================================

router.put(
  "/:id",
  authenticate,
  authorizeAdmin,
  updateCoupon
);

// =====================================================
// DELETE COUPON
// ADMIN ONLY
// =====================================================

router.delete(
  "/:id",
  authenticate,
  authorizeAdmin,
  deleteCoupon
);

module.exports = router;
