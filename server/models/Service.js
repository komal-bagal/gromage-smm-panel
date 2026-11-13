
const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema(
  {
    // Internal service ID
    // Optional at schema level to support older records.
    // New service creation is validated by serviceController.
    serviceId: {
      type: String,
      trim: true,
      default: undefined,
    },

    // Category information
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },

    // Legacy category name
    category: {
      type: String,
      default: "",
      trim: true,
    },

    platform: {
      type: String,
      default: "",
      trim: true,
    },

    // Service details
    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    // Provider information
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      default: null,
    },

    // Legacy provider name
    provider: {
      type: String,
      default: "",
      trim: true,
    },

    providerServiceId: {
      type: String,
      default: null,
      trim: true,
    },

    // Pricing
    cost: {
      type: Number,
      default: 0,
      min: 0,
    },

    sellingPrice: {
      type: Number,
      default: undefined,
      min: 0,
    },

    // Legacy selling rate
    rate: {
      type: Number,
      default: 0,
      min: 0,
    },

    rateQuantity: {
      type: Number,
      default: 1000,
      min: 1,
    },

    // Order limits
    min: {
      type: Number,
      default: 100,
      min: 1,
    },

    max: {
      type: Number,
      default: 10000,
      min: 1,
    },

    // Status
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },

    // Display order
    sortOrder: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Service capabilities
    refill: {
      type: Boolean,
      default: false,
    },

    cancel: {
      type: Boolean,
      default: false,
    },

    dripFeed: {
      type: Boolean,
      default: false,
    },

    // Markup settings
    markupType: {
      type: String,
      enum: ["fixed", "percentage"],
      default: "fixed",
    },

    markupValue: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Provider import tracking
    isImported: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Unique internal service ID.
// Sparse index allows older records without serviceId.
serviceSchema.index(
  { serviceId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      serviceId: { $type: "string" },
    },
  }
);

// Prevent duplicate external service mappings
// for the same provider.
serviceSchema.index(
  {
    providerId: 1,
    providerServiceId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      providerId: { $type: "objectId" },
      providerServiceId: { $type: "string" },
    },
  }
);

const Service =
  mongoose.models.Service ||
  mongoose.model("Service", serviceSchema);

module.exports = Service;
