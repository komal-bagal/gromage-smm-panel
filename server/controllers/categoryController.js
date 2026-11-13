
const mongoose = require("mongoose");
const Category = require("../models/Category");

// ======================================================
// HELPERS
// ======================================================

const normalizeStatus = (status) => {
  const value = String(status || "active").trim().toLowerCase();

  if (["active", "inactive", "disabled"].includes(value)) {
    return value === "disabled" ? "inactive" : value;
  }

  return null;
};

const generateSlug = (name) => {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
};

const escapeRegex = (value) => {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const isValidCategoryId = (categoryId) => {
  return mongoose.Types.ObjectId.isValid(categoryId);
};

// ======================================================
// GET ALL CATEGORIES
// ======================================================

const getCategories = async (req, res) => {
  try {
    const categories = await Category.find().sort({
      sortOrder: 1,
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      message: "Categories fetched successfully",
      count: categories.length,
      categories,
    });
  } catch (error) {
    console.error("Get Categories Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch categories",
    });
  }
};

// Backend-compatible alias
const getAllCategories = getCategories;

// ======================================================
// GET CATEGORY BY ID
// ======================================================

const getCategoryById = async (req, res) => {
  try {
    const { categoryId } = req.params;

    if (!isValidCategoryId(categoryId)) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const category = await Category.findById(categoryId);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category fetched successfully",
      category,
    });
  } catch (error) {
    console.error("Get Category By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch category",
    });
  }
};

// ======================================================
// CREATE CATEGORY
// ======================================================

const createCategory = async (req, res) => {
  try {
    const {
      name,
      description,
      status,
      sortOrder,
    } = req.body || {};

    // Validate category name
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required",
      });
    }

    const trimmedName = name.trim();

    // Validate status
    const normalizedStatus = normalizeStatus(status);

    if (!normalizedStatus) {
      return res.status(400).json({
        success: false,
        message: "Status must be active or inactive",
      });
    }

    // Validate sort order
    const numericSortOrder =
      sortOrder !== undefined ? Number(sortOrder) : 0;

    if (
      !Number.isFinite(numericSortOrder) ||
      numericSortOrder < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Sort order must be a valid non-negative number",
      });
    }

    // Prevent duplicate category names (case-insensitive)
    const existingCategory = await Category.findOne({
      name: {
        $regex: `^${escapeRegex(trimmedName)}$`,
        $options: "i",
      },
    });

    if (existingCategory) {
      return res.status(409).json({
        success: false,
        message: "Category already exists",
      });
    }

    const categoryData = {
      name: trimmedName,
      description:
        typeof description === "string" ? description.trim() : "",
      status: normalizedStatus,
      sortOrder: numericSortOrder,
    };

    // Include slug when supported by the Category schema
    if (Category.schema.path("slug")) {
      categoryData.slug = generateSlug(trimmedName);
    }

    const category = await Category.create(categoryData);

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      category,
    });
  } catch (error) {
    console.error("Create Category Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Category already exists",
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
      message: "Failed to create category",
    });
  }
};

// ======================================================
// UPDATE CATEGORY
// ======================================================

const updateCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;

    if (!isValidCategoryId(categoryId)) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const {
      name,
      description,
      status,
      sortOrder,
    } = req.body || {};

    const category = await Category.findById(categoryId);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    // Update category name
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Category name cannot be empty",
        });
      }

      const trimmedName = name.trim();

      const duplicateCategory = await Category.findOne({
        name: {
          $regex: `^${escapeRegex(trimmedName)}$`,
          $options: "i",
        },
        _id: {
          $ne: category._id,
        },
      });

      if (duplicateCategory) {
        return res.status(409).json({
          success: false,
          message: "Category already exists",
        });
      }

      category.name = trimmedName;

      if (Category.schema.path("slug")) {
        category.slug = generateSlug(trimmedName);
      }
    }

    // Update description
    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({
          success: false,
          message: "Description must be a string",
        });
      }

      category.description = description.trim();
    }

    // Update status
    if (status !== undefined) {
      const normalizedStatus = normalizeStatus(status);

      if (!normalizedStatus) {
        return res.status(400).json({
          success: false,
          message: "Status must be active or inactive",
        });
      }

      category.status = normalizedStatus;
    }

    // Update sort order
    if (sortOrder !== undefined) {
      const numericSortOrder = Number(sortOrder);

      if (
        !Number.isFinite(numericSortOrder) ||
        numericSortOrder < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Sort order must be a valid non-negative number",
        });
      }

      category.sortOrder = numericSortOrder;
    }

    await category.save();

    return res.status(200).json({
      success: true,
      message: "Category updated successfully",
      category,
    });
  } catch (error) {
    console.error("Update Category Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Category already exists",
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
      message: "Failed to update category",
    });
  }
};

// ======================================================
// DELETE CATEGORY
// ======================================================

const deleteCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;

    if (!isValidCategoryId(categoryId)) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const deletedCategory = await Category.findByIdAndDelete(categoryId);

    if (!deletedCategory) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    console.error("Delete Category Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete category",
    });
  }
};

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  getCategories,
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
