
const mongoose = require("mongoose");
const Coupon = require("../models/Coupon");

const {
  validateCoupon,
} = require("../services/couponService");

// ======================================================
// HELPERS
// ======================================================

const normalizeCode = (code) => {
  return String(code || "").trim().toUpperCase();
};

const normalizeDiscountType = (type) => {
  const value = String(type || "percentage").trim().toLowerCase();

  if (value === "flat") return "fixed";

  if (["percentage", "fixed"].includes(value)) {
    return value;
  }

  return null;
};

const serializeCoupon = (coupon) => {
  if (!coupon) return null;

  return typeof coupon.toContractJSON === "function"
    ? coupon.toContractJSON()
    : coupon;
};

const findCouponByIdOrCode = async (id) => {
  let coupon = null;

  if (mongoose.Types.ObjectId.isValid(id)) {
    coupon = await Coupon.findById(id);
  }

  if (!coupon) {
    coupon = await Coupon.findOne({
      code: normalizeCode(id),
    });
  }

  return coupon;
};

const validatePositiveNumber = (value, fieldName) => {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return {
      valid: false,
      message: `${fieldName} must be a number greater than 0`,
    };
  }

  return {
    valid: true,
    value: number,
  };
};

// ======================================================
// GET ALL COUPONS
// GET /api/coupon
// ======================================================

const getCoupons = async (req, res) => {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status && status !== "all") {
      filter.status = new RegExp(
        `^${String(status).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i"
      );
    }

    if (search && String(search).trim()) {
      const searchValue = String(search).trim();
      const regex = new RegExp(
        searchValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      filter.$or = [
        { code: regex },
        { description: regex },
      ];
    }

    const coupons = await Coupon.find(filter).sort({
      createdAt: -1,
    });

    const formattedCoupons = coupons.map(serializeCoupon);

    return res.status(200).json({
      success: true,
      count: coupons.length,
      coupons: formattedCoupons,
      data: formattedCoupons,
    });
  } catch (error) {
    console.error("Get Coupons Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch coupons",
    });
  }
};

// ======================================================
// GET COUPON BY ID OR CODE
// GET /api/coupon/:id
// ======================================================

const getCouponById = async (req, res) => {
  try {
    const { id } = req.params;

    const coupon = await findCouponByIdOrCode(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: `Coupon '${id}' not found`,
      });
    }

    const formattedCoupon = serializeCoupon(coupon);

    return res.status(200).json({
      success: true,
      coupon: formattedCoupon,
      data: formattedCoupon,
    });
  } catch (error) {
    console.error("Get Coupon By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve coupon details",
    });
  }
};

// ======================================================
// CREATE COUPON
// POST /api/coupon
// ======================================================

const createCoupon = async (req, res) => {
  try {
    const {
      code,
      description,
      type,
      discountType,
      value,
      discountValue,
      minSpend,
      minOrderAmount,
      maxDiscount,
      maxDiscountAmount,
      usageLimit,
      perUserLimit,
      startDate,
      expiresAt,
      expiryDate,
      status,
      isActive,
    } = req.body || {};

    // --------------------------------------------------
    // VALIDATE CODE
    // --------------------------------------------------

    const cleanCode = normalizeCode(code);

    if (!cleanCode) {
      return res.status(400).json({
        success: false,
        message: "Coupon code is required",
      });
    }

    if (
      !/^[A-Z0-9_-]+$/.test(cleanCode) ||
      cleanCode.length < 3 ||
      cleanCode.length > 30
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Coupon code must contain 3 to 30 uppercase letters, numbers, hyphens or underscores",
      });
    }

    const existingCoupon = await Coupon.findOne({
      code: cleanCode,
    });

    if (existingCoupon) {
      return res.status(409).json({
        success: false,
        message: `Coupon code '${cleanCode}' already exists`,
      });
    }

    // --------------------------------------------------
    // VALIDATE DISCOUNT TYPE AND VALUE
    // --------------------------------------------------

    const rawType =
      discountType !== undefined
        ? discountType
        : type !== undefined
          ? type
          : "percentage";

    const finalType = normalizeDiscountType(rawType);

    if (!finalType) {
      return res.status(400).json({
        success: false,
        message: "Discount type must be percentage or fixed",
      });
    }

    const rawValue =
      discountValue !== undefined ? discountValue : value;

    const valueValidation = validatePositiveNumber(
      rawValue,
      "Discount value"
    );

    if (!valueValidation.valid) {
      return res.status(400).json({
        success: false,
        message: valueValidation.message,
      });
    }

    const numericValue = valueValidation.value;

    if (finalType === "percentage" && numericValue > 100) {
      return res.status(400).json({
        success: false,
        message: "Percentage discount cannot exceed 100%",
      });
    }

    // --------------------------------------------------
    // VALIDATE MINIMUM ORDER AND MAXIMUM DISCOUNT
    // --------------------------------------------------

    const rawMinOrder =
      minOrderAmount !== undefined ? minOrderAmount : minSpend;

    const rawMaxDiscount =
      maxDiscountAmount !== undefined
        ? maxDiscountAmount
        : maxDiscount;

    const numericMinOrder =
      rawMinOrder === undefined ? 0 : Number(rawMinOrder);

    const numericMaxDiscount =
      rawMaxDiscount === undefined || rawMaxDiscount === ""
        ? 0
        : Number(rawMaxDiscount);

    if (
      !Number.isFinite(numericMinOrder) ||
      numericMinOrder < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Minimum order amount must be non-negative",
      });
    }

    if (
      !Number.isFinite(numericMaxDiscount) ||
      numericMaxDiscount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Maximum discount amount must be non-negative",
      });
    }

    // --------------------------------------------------
    // VALIDATE USAGE LIMITS
    // --------------------------------------------------

    const numericUsageLimit =
      usageLimit === undefined || usageLimit === null || usageLimit === ""
        ? null
        : Number(usageLimit);

    if (
      numericUsageLimit !== null &&
      (
        !Number.isInteger(numericUsageLimit) ||
        numericUsageLimit < 1
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Usage limit must be a positive integer",
      });
    }

    const numericPerUserLimit =
      perUserLimit === undefined ? 1 : Number(perUserLimit);

    if (
      !Number.isInteger(numericPerUserLimit) ||
      numericPerUserLimit < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Per-user limit must be a positive integer",
      });
    }

    // --------------------------------------------------
    // VALIDATE DATES
    // --------------------------------------------------

    const rawExpiry = expiryDate || expiresAt;

    if (!rawExpiry) {
      return res.status(400).json({
        success: false,
        message: "Expiry date is required",
      });
    }

    const parsedExpiry = new Date(rawExpiry);

    if (Number.isNaN(parsedExpiry.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid expiry date format",
      });
    }

    // Preserve the frontend's date-only expiry behavior.
    if (
      typeof rawExpiry === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry)
    ) {
      parsedExpiry.setHours(23, 59, 59, 999);
    }

    const parsedStartDate = startDate
      ? new Date(startDate)
      : new Date();

    if (Number.isNaN(parsedStartDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid start date format",
      });
    }

    if (parsedExpiry < parsedStartDate) {
      return res.status(400).json({
        success: false,
        message: "Expiry date cannot be before the start date",
      });
    }

    // --------------------------------------------------
    // DETERMINE ACTIVE STATUS
    // --------------------------------------------------

    const explicitlyActive =
      isActive !== undefined
        ? isActive === true || isActive === "true"
        : String(status || "Active").toLowerCase() !== "disabled";

    // --------------------------------------------------
    // CREATE COUPON
    // --------------------------------------------------

    const couponData = {
      code: cleanCode,
      description:
        typeof description === "string" ? description.trim() : "",
      discountType: finalType,
      discountValue: numericValue,
      minOrderAmount: numericMinOrder,
      maxDiscountAmount: numericMaxDiscount,
      usageLimit: numericUsageLimit,
      perUserLimit: numericPerUserLimit,
      expiryDate: parsedExpiry,
      isActive: explicitlyActive,
      status: !explicitlyActive
        ? "Disabled"
        : parsedExpiry < new Date()
          ? "Expired"
          : "Active",
    };

    // Add startDate only when the schema supports it.
    if (Coupon.schema.path("startDate")) {
      couponData.startDate = parsedStartDate;
    }

    // Add createdBy only when supported by the schema.
    if (Coupon.schema.path("createdBy") && req.user?._id) {
      couponData.createdBy = req.user._id;
    }

    const coupon = await Coupon.create(couponData);
    const formattedCoupon = serializeCoupon(coupon);

    return res.status(201).json({
      success: true,
      message: `Coupon '${cleanCode}' created successfully`,
      coupon: formattedCoupon,
      data: formattedCoupon,
    });
  } catch (error) {
    console.error("Create Coupon Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Coupon code already exists",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create coupon",
    });
  }
};

// ======================================================
// UPDATE COUPON
// PUT /api/coupon/:id
// ======================================================

const updateCoupon = async (req, res) => {
  try {
    const { id } = req.params;

    const coupon = await findCouponByIdOrCode(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: `Coupon '${id}' not found`,
      });
    }

    const {
      code,
      description,
      type,
      discountType,
      value,
      discountValue,
      minSpend,
      minOrderAmount,
      maxDiscount,
      maxDiscountAmount,
      usageLimit,
      perUserLimit,
      startDate,
      expiresAt,
      expiryDate,
      status,
      isActive,
    } = req.body || {};

    // --------------------------------------------------
    // UPDATE CODE
    // --------------------------------------------------

    if (code !== undefined) {
      const cleanCode = normalizeCode(code);

      if (
        !/^[A-Z0-9_-]+$/.test(cleanCode) ||
        cleanCode.length < 3 ||
        cleanCode.length > 30
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid coupon code",
        });
      }

      const duplicate = await Coupon.findOne({
        code: cleanCode,
        _id: { $ne: coupon._id },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: `Coupon code '${cleanCode}' is already taken`,
        });
      }

      coupon.code = cleanCode;
    }

    // --------------------------------------------------
    // UPDATE DESCRIPTION
    // --------------------------------------------------

    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({
          success: false,
          message: "Description must be a string",
        });
      }

      coupon.description = description.trim();
    }

    // --------------------------------------------------
    // UPDATE DISCOUNT TYPE
    // --------------------------------------------------

    if (discountType !== undefined || type !== undefined) {
      const rawType =
        discountType !== undefined ? discountType : type;

      const finalType = normalizeDiscountType(rawType);

      if (!finalType) {
        return res.status(400).json({
          success: false,
          message: "Discount type must be percentage or fixed",
        });
      }

      coupon.discountType = finalType;
    }

    // --------------------------------------------------
    // UPDATE DISCOUNT VALUE
    // --------------------------------------------------

    if (discountValue !== undefined || value !== undefined) {
      const rawValue =
        discountValue !== undefined ? discountValue : value;

      const validation = validatePositiveNumber(
        rawValue,
        "Discount value"
      );

      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          message: validation.message,
        });
      }

      coupon.discountValue = validation.value;
    }

    if (
      coupon.discountType === "percentage" &&
      coupon.discountValue > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Percentage discount cannot exceed 100%",
      });
    }

    // --------------------------------------------------
    // UPDATE ORDER AMOUNTS
    // --------------------------------------------------

    const rawMinOrder =
      minOrderAmount !== undefined ? minOrderAmount : minSpend;

    if (rawMinOrder !== undefined) {
      const numericValue = Number(rawMinOrder);

      if (!Number.isFinite(numericValue) || numericValue < 0) {
        return res.status(400).json({
          success: false,
          message: "Minimum order amount must be non-negative",
        });
      }

      coupon.minOrderAmount = numericValue;
    }

    const rawMaxDiscount =
      maxDiscountAmount !== undefined
        ? maxDiscountAmount
        : maxDiscount;

    if (rawMaxDiscount !== undefined) {
      const numericValue = Number(rawMaxDiscount);

      if (!Number.isFinite(numericValue) || numericValue < 0) {
        return res.status(400).json({
          success: false,
          message: "Maximum discount amount must be non-negative",
        });
      }

      coupon.maxDiscountAmount = numericValue;
    }

    // --------------------------------------------------
    // UPDATE USAGE LIMITS
    // --------------------------------------------------

    if (usageLimit !== undefined) {
      const numericValue =
        usageLimit === null || usageLimit === ""
          ? null
          : Number(usageLimit);

      if (
        numericValue !== null &&
        (
          !Number.isInteger(numericValue) ||
          numericValue < 1
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Usage limit must be a positive integer",
        });
      }

      if (
        numericValue !== null &&
        coupon.usedCount !== undefined &&
        numericValue < coupon.usedCount
      ) {
        return res.status(400).json({
          success: false,
          message: "Usage limit cannot be less than current redemptions",
        });
      }

      coupon.usageLimit = numericValue;
    }

    if (perUserLimit !== undefined) {
      const numericValue = Number(perUserLimit);

      if (!Number.isInteger(numericValue) || numericValue < 1) {
        return res.status(400).json({
          success: false,
          message: "Per-user limit must be a positive integer",
        });
      }

      coupon.perUserLimit = numericValue;
    }

    // --------------------------------------------------
    // UPDATE DATES
    // --------------------------------------------------

    if (startDate !== undefined) {
      const parsed = new Date(startDate);

      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid start date format",
        });
      }

      if (Coupon.schema.path("startDate")) {
        coupon.startDate = parsed;
      }
    }

    const rawExpiry = expiryDate || expiresAt;

    if (rawExpiry !== undefined) {
      const parsed = new Date(rawExpiry);

      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid expiry date format",
        });
      }

      if (
        typeof rawExpiry === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry)
      ) {
        parsed.setHours(23, 59, 59, 999);
      }

      coupon.expiryDate = parsed;
    }

    if (
      coupon.startDate &&
      coupon.expiryDate &&
      coupon.expiryDate < coupon.startDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Expiry date cannot be before the start date",
      });
    }

    // --------------------------------------------------
    // UPDATE ACTIVE STATUS
    // --------------------------------------------------

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isActive must be a boolean",
        });
      }

      coupon.isActive = isActive;
      coupon.status = isActive ? "Active" : "Disabled";
    } else if (status !== undefined) {
      const normalizedStatus = String(status).trim().toLowerCase();

      if (
        !["active", "disabled", "inactive", "expired"].includes(
          normalizedStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid coupon status",
        });
      }

      coupon.status =
        normalizedStatus === "inactive"
          ? "Disabled"
          : normalizedStatus.charAt(0).toUpperCase() +
            normalizedStatus.slice(1);

      coupon.isActive = normalizedStatus === "active";
    }

    await coupon.save();

    const formattedCoupon = serializeCoupon(coupon);

    return res.status(200).json({
      success: true,
      message: `Coupon '${coupon.code}' updated successfully`,
      coupon: formattedCoupon,
      data: formattedCoupon,
    });
  } catch (error) {
    console.error("Update Coupon Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Coupon code already exists",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update coupon",
    });
  }
};

// ======================================================
// DELETE COUPON
// DELETE /api/coupon/:id
// ======================================================

const deleteCoupon = async (req, res) => {
  try {
    const { id } = req.params;

    const coupon = await findCouponByIdOrCode(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: `Coupon '${id}' not found`,
      });
    }

    await Coupon.findByIdAndDelete(coupon._id);

    return res.status(200).json({
      success: true,
      message: `Coupon '${coupon.code}' deleted successfully`,
      id: coupon._id,
    });
  } catch (error) {
    console.error("Delete Coupon Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete coupon",
    });
  }
};

// ======================================================
// VALIDATE COUPON FOR ORDER
// POST /api/coupon/validate
// ======================================================

const validateCouponForOrder = async (req, res) => {
  try {
    const {
      code,
      orderAmount,
    } = req.body || {};

    if (!normalizeCode(code)) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: "Coupon code is required",
      });
    }

    const result = await validateCoupon({
      code: normalizeCode(code),
      userId: req.user?._id,
      orderAmount: Number(orderAmount),
    });

    return res.status(200).json({
      success: true,
      valid: true,
      message: "Coupon applied successfully",
      coupon: {
        id: result.coupon._id,
        code: result.coupon.code,
        discountType: result.coupon.discountType,
        discountValue: result.coupon.discountValue,
      },
      code: result.coupon.code,
      discountType: result.coupon.discountType,
      discountValue: result.coupon.discountValue,
      orderAmount: result.orderAmount,
      discountAmount: result.discountAmount,
      finalAmount: result.finalAmount,
    });
  } catch (error) {
    console.error("Validate Coupon Error:", error);

    return res.status(400).json({
      success: false,
      valid: false,
      message: error.message || "Invalid coupon",
    });
  }
};

// Backend-compatible alias
const validateCouponController = validateCouponForOrder;

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  getCoupons,
  getCouponById,
  createCoupon,
  updateCoupon,
  deleteCoupon,

  // Frontend-compatible validation handler
  validateCouponForOrder,

  // Backend-compatible validation handler
  validateCouponController,
};
