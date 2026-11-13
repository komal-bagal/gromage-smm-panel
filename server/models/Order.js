
const mongoose = require("mongoose");

const ORDER_STATUSES = [
  "pending",
  "processing",
  "in_progress",
  "completed",
  "partial",
  "canceled",
  "refunded",
  "failed",
];

const orderSchema = new mongoose.Schema(
  {
    // Legacy dashboard fields
    orderId: {
      type: String,
      trim: true,
      default: undefined,
    },
    user: {
      type: String,
      trim: true,
      default: "Customer",
    },
    service: {
      type: String,
      trim: true,
      default: "General Service",
    },
    category: {
      type: String,
      trim: true,
      default: "General",
    },
    provider: {
      type: String,
      trim: true,
      default: "Direct",
    },
    cost: {
      type: Number,
      default: 0,
      min: 0,
    },
    refillStatus: {
      type: String,
      enum: [
        "Not Applicable",
        "Available",
        "Requested",
        "Approved",
        "Rejected",
        "Completed",
      ],
      default: "Not Applicable",
    },
    isDripFeed: {
      type: Boolean,
      default: false,
    },
    logs: [
      {
        action: { type: String, required: true },
        status: { type: String, default: "Success" },
        details: { type: String, default: "" },
        timestamp: { type: Date, default: Date.now },
      },
    ],

    // User
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Service
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
      index: true,
    },

    // Reseller
    resellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Reseller",
      default: null,
      index: true,
    },
    resellerRefundedAt: {
      type: Date,
      default: null,
    },

    // Provider
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      default: null,
      index: true,
    },
    providerOrderId: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    providerResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    providerError: {
      type: String,
      default: null,
      trim: true,
    },
    providerSubmittedAt: {
      type: Date,
      default: null,
    },

    // Idempotency
    idempotencyKey: {
      type: String,
      trim: true,
      default: undefined,
    },

    // Wallet
    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Wallet",
      default: null,
      index: true,
    },
    walletTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WalletTransaction",
      default: null,
      index: true,
    },

    // Order details
    link: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    charge: {
      type: Number,
      required: true,
      min: 0,
    },

    // Coupon
    couponId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Coupon",
      default: null,
      index: true,
    },
    couponCode: {
      type: String,
      default: null,
      trim: true,
      uppercase: true,
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    originalCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Status
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
      index: true,
    },

    // Start count and remaining quantity
    startCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    remains: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Refill
    refill: {
      type: Boolean,
      default: false,
      index: true,
    },
    refillId: {
      type: String,
      default: null,
      trim: true,
    },

    // Cancel
    cancel: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Drip feed
    // Mixed supports Boolean values and legacy nested objects.
    dripFeed: {
      type: mongoose.Schema.Types.Mixed,
      default: false,
      index: true,
    },
    runs: {
      type: Number,
      default: null,
      min: 1,
    },
    interval: {
      type: Number,
      default: null,
      min: 1,
    },

    // Note
    note: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Legacy order ID uniqueness
orderSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      orderId: { $type: "string" },
    },
  }
);

// User order history
orderSchema.index({ userId: 1, createdAt: -1 });

// User + status
orderSchema.index({
  userId: 1,
  status: 1,
  createdAt: -1,
});

// Provider + status
orderSchema.index({
  providerId: 1,
  status: 1,
  createdAt: -1,
});

// Status queries
orderSchema.index({ status: 1, createdAt: -1 });

// Drip feed queries
orderSchema.index({
  dripFeed: 1,
  status: 1,
  createdAt: -1,
});

// Coupon history
orderSchema.index({ couponId: 1, createdAt: -1 });

// Reseller history
orderSchema.index({ resellerId: 1, createdAt: -1 });

// Idempotency protection
orderSchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: "string" },
    },
  }
);

// Provider order unique protection
orderSchema.index(
  {
    providerId: 1,
    providerOrderId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      providerId: { $type: "objectId" },
      providerOrderId: { $type: "string" },
    },
  }
);

// Generate order ID and initial activity log
orderSchema.pre("save", function () {
  if (!this.orderId) {
    this.orderId = `ORD-${Date.now()
      .toString()
      .slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
  }

  if (this.isNew && (!this.logs || this.logs.length === 0)) {
    this.logs = [
      {
        action: "Order Placed",
        status: "Success",
        details: "Order created successfully",
        timestamp: new Date(),
      },
    ];
  }

  if (this.remains === undefined || this.remains === null) {
    this.remains = this.quantity;
  }
});

const Order =
  mongoose.models.Order ||
  mongoose.model("Order", orderSchema);

module.exports = Order;
