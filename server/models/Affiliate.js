
const mongoose = require("mongoose");
const crypto = require("crypto");

const affiliateSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },

    affiliateId: {
      type: String,
      unique: true,
      index: true,
    },

    partnerName: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
      index: true,
    },

    referralCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 20,
      match: /^[A-Z0-9_-]+$/,
    },

    referredUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    processedCommissionOrders: [
      {
        type: String,
        trim: true,
      },
    ],

    commissionRate: {
      type: Number,
      default: 5,
      min: 0,
      max: 100,
    },

    totalReferrals: {
      type: Number,
      default: 0,
      min: 0,
    },

    referralCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    conversionCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalEarnings: {
      type: Number,
      default: 0,
      min: 0,
    },

    pendingEarnings: {
      type: Number,
      default: 0,
      min: 0,
    },

    paidEarnings: {
      type: Number,
      default: 0,
      min: 0,
    },

    status: {
      type: String,
      enum: ["Active", "Disabled"],
      default: "Active",
      index: true,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

affiliateSchema.pre("validate", function () {
  if (!this.user && this.userId) {
    this.user = this.userId;
  }

  if (!this.userId && this.user) {
    this.userId = this.user;
  }

  if (!this.affiliateId) {
    this.affiliateId =
      `AFF-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  }

  if (this.referralCode) {
    this.referralCode = this.referralCode.trim().toUpperCase();
  }

  if (this.isModified("isActive")) {
    this.status = this.isActive ? "Active" : "Disabled";
  } else if (this.isModified("status")) {
    this.isActive = this.status === "Active";
  }

  if (this.isModified("totalReferrals")) {
    this.referralCount = this.totalReferrals;
  } else if (this.isModified("referralCount")) {
    this.totalReferrals = this.referralCount;
  }
});

affiliateSchema.methods.toContractJSON = function () {
  const obj = this.toObject();

  const populatedUser =
    this.user && typeof this.user === "object"
      ? this.user
      : null;

  const userId = this.userId || this.user?._id || this.user;

  const pendingBalance = Math.max(
    0,
    (this.totalEarnings || 0) - (this.paidEarnings || 0)
  );

  return {
    ...obj,
    id: this.affiliateId || String(this._id),
    _id: this._id,
    userId: userId ? String(userId) : "",
    user: this.partnerName || populatedUser?.name || "",
    email: this.email || populatedUser?.email || "",
    referralCode: this.referralCode,
    referralCount: this.referralCount || this.totalReferrals || 0,
    conversionCount: this.conversionCount || 0,
    commissionRate: this.commissionRate,
    totalEarnings: Number((this.totalEarnings || 0).toFixed(2)),
    pendingEarnings: Number((this.pendingEarnings || 0).toFixed(2)),
    paidEarnings: Number((this.paidEarnings || 0).toFixed(2)),
    pendingBalance: Number(pendingBalance.toFixed(2)),
    status: this.status,
    isActive: this.isActive,
    joinedAt: this.createdAt
      ? new Date(this.createdAt).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
  };
};

const Affiliate =
  mongoose.models.Affiliate ||
  mongoose.model("Affiliate", affiliateSchema);

module.exports = Affiliate;
