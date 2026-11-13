
const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },

    sortOrder: {
      type: Number,
      default: 0,
      min: 0,
    },

    slug: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// ======================================================
// GENERATE SLUG AUTOMATICALLY
// ======================================================

categorySchema.pre("save", function () {
  if (this.name && !this.slug) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  }
});

// ======================================================
// MODEL EXPORT
// ======================================================

module.exports =
  mongoose.models.Category ||
  mongoose.model("Category", categorySchema);
