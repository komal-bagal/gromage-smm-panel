
const mongoose = require("mongoose");

const providerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    // Provider API configuration
    apiUrl: {
      type: String,
      required: true,
      trim: true,
    },

    // Legacy URL compatibility
    url: {
      type: String,
      default: "",
      trim: true,
    },

    apiKey: {
      type: String,
      required: true,
      trim: true,
      select: false,
    },

    balance: {
      type: Number,
      default: 0,
    },

    currency: {
      type: String,
      default: "USD",
      trim: true,
    },

    services: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },

    // Provider display order
    sortOrder: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Lower number means higher priority
    priority: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Priority must be an integer",
      },
      index: true,
    },

    isDefault: {
      type: Boolean,
      default: false,
    },

    autoSync: {
      type: Boolean,
      default: true,
    },

    autoRefill: {
      type: Boolean,
      default: false,
    },

    lastSync: {
      type: String,
      default: "Never",
    },

    lastOrderSync: {
      type: String,
      default: "Never",
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    // Automatic pricing margin settings
    autoMarginEnabled: {
      type: Boolean,
      default: true,
    },

    autoMarginType: {
      type: String,
      enum: ["percentage", "fixed"],
      default: "percentage",
    },

    autoMarginPercent: {
      type: Number,
      default: 20,
      min: 0,
    },

    autoMarginFixed: {
      type: Number,
      default: 5,
      min: 0,
    },

    minMargin: {
      type: Number,
      default: 1,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

const Provider =
  mongoose.models.Provider ||
  mongoose.model("Provider", providerSchema);

module.exports = Provider;