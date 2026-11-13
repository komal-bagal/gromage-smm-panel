
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

// ======================================================
// JWT CONFIGURATION
// ======================================================

const JWT_ISSUER = "gromage-smm-panel";
const JWT_AUDIENCE = "gromage-client";
const JWT_ALGORITHM = "HS256";

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET is missing or too weak");
  }

  return secret;
};

// ======================================================
// AUTHENTICATION MIDDLEWARE
// ======================================================

const authMiddleware = async (req, res, next) => {
  try {
    let token = null;

    const authHeader = req.headers.authorization;

    // Bearer token authentication
    if (authHeader) {
      const parts = authHeader.trim().split(/\s+/);

      if (
        parts.length !== 2 ||
        parts[0].toLowerCase() !== "bearer" ||
        !parts[1]
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid authorization format"
        });
      }

      token = parts[1];
    }

    // Cookie authentication fallback
    if (!token) {
      token =
        req.cookies?.admin_token ||
        req.cookies?.token ||
        null;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    // Verify JWT
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    });

    // Validate user ID
    if (
      !decoded ||
      !decoded.userId ||
      !mongoose.Types.ObjectId.isValid(decoded.userId)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid token"
      });
    }

    // Find authenticated user
    const user = await User.findById(decoded.userId)
      .select("_id name email balance role status")
      .lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user no longer exists"
      });
    }

    // Block inactive accounts
    if (
      user.status === "suspended" ||
      user.status === "inactive"
    ) {
      return res.status(403).json({
        success: false,
        message: "Account is suspended or inactive"
      });
    }

    // Attach authenticated user
    req.user = user;
    req.userId = user._id;

    return next();

  } catch (error) {
    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token"
      });
    }

    console.error(
      "AUTH MIDDLEWARE ERROR:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Authentication service error"
    });
  }
};

// ======================================================
// ADMIN AUTHORIZATION
// ======================================================

const authorizeAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  if (req.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Forbidden: Admin access required"
    });
  }

  return next();
};

// ======================================================
// EXPORTS
// Supports default and named imports
// ======================================================

module.exports = authMiddleware;
module.exports.authenticate = authMiddleware;
module.exports.authorizeAdmin = authorizeAdmin;
