
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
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

const generateToken = (user) => {
  return jwt.sign(
    {
      userId: user._id,
      email: user.email,
      role: user.role
    },
    getJwtSecret(),
    {
      expiresIn: "1d",
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    }
  );
};

const isAccountInactive = (user) => {
  return user.status === "suspended" || user.status === "inactive";
};

// ======================================================
// REGISTER USER
// ======================================================

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required"
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters"
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered. Please sign in or reset your password.",
        isRegistered: true,
        hasPassword: existingUser.hasPassword !== false,
        authProvider: existingUser.authProvider || "local"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      authProvider: "local",
      hasPassword: true,
      role: "user",
      status: "active"
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        balance: user.balance,
        role: user.role,
        status: user.status
      }
    });
  } catch (error) {
    console.error("REGISTER ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error during registration"
    });
  }
};

// ======================================================
// LOGIN USER
// ======================================================

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim()
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (isAccountInactive(user)) {
      return res.status(403).json({
        success: false,
        message: "Your account has been deactivated or suspended. Please contact support."
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      if (user.hasPassword === false || user.authProvider === "google") {
        return res.status(401).json({
          success: false,
          message: "This account was created with Google Sign-In. Please sign in with Google or use Forgot Password to set a password.",
          hasPassword: false,
          authProvider: "google"
        });
      }

      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        balance: user.balance,
        role: user.role,
        status: user.status
      }
    });
  } catch (error) {
    console.error("LOGIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error during login"
    });
  }
};

// ======================================================
// GOOGLE AUTHENTICATION
// ======================================================

const googleAuth = async (req, res) => {
  try {
    const { credential, accessToken } = req.body || {};

    if (!credential && !accessToken) {
      return res.status(400).json({
        success: false,
        message: "Google credential or access token is required"
      });
    }

    let googleEmail = null;
    let googleName = null;
    let emailVerified = false;

    if (credential) {
      const googleRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );

      if (!googleRes.ok) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired Google credential"
        });
      }

      const payload = await googleRes.json();
      const expectedClientId = process.env.GOOGLE_CLIENT_ID;

      if (expectedClientId && payload.aud !== expectedClientId) {
        return res.status(401).json({
          success: false,
          message: "Google token audience mismatch"
        });
      }

      emailVerified =
        payload.email_verified === true ||
        payload.email_verified === "true";

      googleEmail = payload.email;
      googleName =
        payload.name ||
        payload.given_name ||
        (payload.email ? payload.email.split("@")[0] : "Customer");
    } else {
      const expectedClientId = process.env.GOOGLE_CLIENT_ID;

      if (expectedClientId) {
        const tokenInfoRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
        );

        if (!tokenInfoRes.ok) {
          return res.status(401).json({
            success: false,
            message: "Invalid or expired Google access token"
          });
        }

        const tokenInfo = await tokenInfoRes.json();
        const tokenAud = tokenInfo.aud || tokenInfo.azp;

        if (tokenAud && tokenAud !== expectedClientId) {
          return res.status(401).json({
            success: false,
            message: "Google token audience mismatch"
          });
        }
      }

      const googleRes = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        }
      );

      if (!googleRes.ok) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired Google access token"
        });
      }

      const payload = await googleRes.json();

      emailVerified =
        payload.email_verified === true ||
        payload.email_verified === "true";

      googleEmail = payload.email;
      googleName =
        payload.name ||
        payload.given_name ||
        (payload.email ? payload.email.split("@")[0] : "Customer");
    }

    if (!googleEmail) {
      return res.status(400).json({
        success: false,
        message: "Unable to retrieve email from Google account"
      });
    }

    if (!emailVerified) {
      return res.status(403).json({
        success: false,
        message: "Google account email is not verified"
      });
    }

    const normalizedEmail = googleEmail.toLowerCase().trim();

    let user = await User.findOne({
      email: normalizedEmail
    });

    if (!user) {
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const hashedPassword = await bcrypt.hash(randomPassword, 10);

      user = await User.create({
        name: googleName.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        authProvider: "google",
        hasPassword: false,
        role: "user",
        status: "active"
      });
    }

    if (isAccountInactive(user)) {
      return res.status(403).json({
        success: false,
        message: "Your account has been deactivated or suspended. Please contact support."
      });
    }

    if (user.role !== "user") {
      return res.status(403).json({
        success: false,
        message: "Google Sign-In is restricted to customer accounts."
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: "Google authentication successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        balance: user.balance,
        role: user.role,
        status: user.status,
        authProvider: user.authProvider || "google",
        hasPassword: user.hasPassword !== false
      }
    });
  } catch (error) {
    console.error("GOOGLE AUTH ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error during Google authentication"
    });
  }
};

// ======================================================
// LOGOUT USER
// ======================================================

const logoutUser = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Logout successful"
  });
};

// ======================================================
// FORGOT PASSWORD
// ======================================================

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Email address is required"
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email address."
      });
    }

    if (isAccountInactive(user)) {
      return res.status(403).json({
        success: false,
        message: "This account has been deactivated or suspended."
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");

    const hashedToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(
      Date.now() + 60 * 60 * 1000
    );

    await user.save();

    const clientOrigin = (
      process.env.CLIENT_URL || "http://localhost:5175"
    ).replace(/\/+$/, "");

    const resetUrl =
      `${clientOrigin}/reset-password?token=${resetToken}` +
      `&email=${encodeURIComponent(user.email)}`;

    // Development-only reset link.
    // Production must deliver this link through a configured email service.
    if (process.env.NODE_ENV !== "production") {
      console.log("PASSWORD RESET URL:", resetUrl);
    }

    return res.status(200).json({
      success: true,
      message: user.hasPassword === false
        ? "Password setup instructions have been generated."
        : "Password reset instructions have been generated.",
      ...(process.env.NODE_ENV !== "production"
        ? {
            resetUrl,
            resetToken,
            email: user.email
          }
        : {}),
      hasPassword: user.hasPassword !== false
    });
  } catch (error) {
    console.error("FORGOT PASSWORD ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while processing password reset"
    });
  }
};

// ======================================================
// RESET PASSWORD
// ======================================================

const resetPassword = async (req, res) => {
  try {
    const { token, newPassword, email } = req.body || {};

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Password reset token is required"
      });
    }

    if (
      typeof newPassword !== "string" ||
      newPassword.length < 6
    ) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters"
      });
    }

    const hashedToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const query = {
      resetPasswordToken: hashedToken,
      resetPasswordExpires: {
        $gt: new Date()
      }
    };

    if (email) {
      query.email = email.toLowerCase().trim();
    }

    const user = await User.findOne(query);

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset link. Please request a new link."
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.hasPassword = true;
    user.authProvider = user.authProvider || "local";
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password configured successfully. You can now log in."
    });
  } catch (error) {
    console.error("RESET PASSWORD ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while resetting password"
    });
  }
};

// ======================================================
// EXPORT
// ======================================================

module.exports = {
  registerUser,
  loginUser,
  googleAuth,
  logoutUser,
  forgotPassword,
  resetPassword
};
