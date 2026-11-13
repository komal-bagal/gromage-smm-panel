
const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, "Coupon code is required"],
      unique: true,
      trim: true,
      uppercase: true,
      minlength: [3, "Coupon code must be at least 3 characters"],
      match: [
        /^[A-Z0-9_-]+$/,
        "Code can only contain uppercase letters, numbers, hyphens, and underscores",
      ],
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    discountType: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true,
      default: "percentage",
    },

    discountValue: {
      type: Number,
      required: [true, "Discount value is required"],
      min: [0.01, "Discount value must be greater than 0"],
    },

    minOrderAmount: {
      type: Number,
      default: 0,
      min: [0, "Minimum order amount cannot be negative"],
    },

    maxDiscountAmount: {
      type: Number,
      default: null,
      min: [0, "Maximum discount cannot be negative"],
    },

    usageLimit: {
      type: Number,
      default: null,
      min: [1, "Usage limit must be at least 1"],
    },

    usageCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    perUserLimit: {
      type: Number,
      default: 1,
      min: 1,
    },

    startDate: {
      type: Date,
      default: Date.now,
    },

    expiryDate: {
      type: Date,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    status: {
      type: String,
      enum: ["Active", "Disabled", "Expired"],
      default: "Active",
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

couponSchema.pre("save", function () {
  if (this.code) {
    this.code = this.code.trim().toUpperCase();
  }

  if (!this.isActive) {
    this.status = "Disabled";
  } else if (
    this.expiryDate &&
    new Date(this.expiryDate).getTime() < Date.now()
  ) {
    this.status = "Expired";
  } else {
    this.status = "Active";
  }
});

couponSchema.methods.toContractJSON = function () {
  const obj = this.toObject();

  const expiresAt = this.expiryDate
    ? new Date(this.expiryDate).toISOString().split("T")[0]
    : "";

  return {
    ...obj,
    id: String(this._id),
    type: this.discountType,
    value: this.discountValue,
    minSpend: this.minOrderAmount,
    maxDiscount: this.maxDiscountAmount,
    used: this.usageCount,
    expiresAt,
  };
};

couponSchema.index({ expiryDate: 1 });

const Coupon =
  mongoose.models.Coupon ||
  mongoose.model("Coupon", couponSchema);

module.exports = Coupon;
