
const express = require("express");

const {
  getCategories,
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} = require("../controllers/categoryController");

const {
  authenticate,
  authorizeAdmin,
} = require("../middleware/authMiddleware");

const router = express.Router();

// ======================================================
// GET ALL CATEGORIES
// ======================================================

router.get("/", authenticate, getCategories);

// ======================================================
// GET SINGLE CATEGORY
// ======================================================

router.get("/:categoryId", authenticate, getCategoryById);

// ======================================================
// CREATE CATEGORY (ADMIN ONLY)
// ======================================================

router.post("/", authenticate, authorizeAdmin, createCategory);

// ======================================================
// UPDATE CATEGORY (ADMIN ONLY)
// ======================================================

router.put("/:categoryId", authenticate, authorizeAdmin, updateCategory);

// ======================================================
// DELETE CATEGORY (ADMIN ONLY)
// ======================================================

router.delete("/:categoryId", authenticate, authorizeAdmin, deleteCategory);

// ======================================================
// EXPORT
// ======================================================

module.exports = router;
