
const mongoose = require("mongoose");

const Affiliate = require("../models/Affiliate");
const AffiliatePayout = require("../models/AffiliatePayout");
const AffiliateSetting = require("../models/AffiliateSetting");
const User = require("../models/User");

const {
  createAffiliate: createAffiliateService,
  getAffiliateByUser,
  getAffiliateByReferralCode,
  addReferral,
  addCommission,
  markEarningsPaid,
  deactivateAffiliate,
  activateAffiliate,
} = require("../services/affiliateService");

// ======================================================
// HELPERS
// ======================================================

const getUserId = (req) => req.user?._id || req.user?.id;

const isAdmin = (req) => req.user?.role === "admin";

const findAffiliate = async (id) => {
  let affiliate = null;

  if (mongoose.Types.ObjectId.isValid(id)) {
    affiliate = await Affiliate.findById(id);
  }

  if (!affiliate) {
    affiliate = await Affiliate.findOne({
      $or: [
        { affiliateId: id },
        { referralCode: String(id).trim().toUpperCase() },
      ],
    });
  }

  return affiliate;
};

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ======================================================
// GET AFFILIATE OVERVIEW
// GET /api/affiliate/data
// GET /api/affiliate/overview
// ADMIN
// ======================================================

const getAffiliateOverview = async (req, res) => {
  try {
    const settings = await AffiliateSetting.getSettings();

    const affiliates = await Affiliate.find()
      .populate("user", "name email role status")
      .sort({ createdAt: -1 });

    const payoutRequests = await AffiliatePayout.find()
      .sort({ createdAt: -1 });

    const totalAffiliates = affiliates.length;

    const activeAffiliates = affiliates.filter(
      (affiliate) =>
        affiliate.isActive &&
        affiliate.status === "Active"
    ).length;

    const totalReferrals = affiliates.reduce(
      (total, affiliate) =>
        total + Number(affiliate.referralCount || affiliate.totalReferrals || 0),
      0
    );

    const totalCommission = affiliates.reduce(
      (total, affiliate) =>
        total + Number(affiliate.totalEarnings || 0),
      0
    );

    const paidEarnings = affiliates.reduce(
      (total, affiliate) =>
        total + Number(affiliate.paidEarnings || 0),
      0
    );

    const pendingPayouts = payoutRequests
      .filter((payout) => payout.status === "Pending")
      .reduce(
        (total, payout) => total + Number(payout.amount || 0),
        0
      );

    const affiliateData = affiliates.map((affiliate) =>
      affiliate.toContractJSON()
    );

    const payoutData = payoutRequests.map((payout) =>
      payout.toContractJSON()
    );

    return res.status(200).json({
      success: true,
      totalAffiliates,
      activeAffiliates,
      totalReferrals,
      totalCommission: Number(totalCommission.toFixed(2)),
      paidCommissions: `₹${paidEarnings.toLocaleString("en-IN")}`,
      pendingPayouts: `₹${pendingPayouts.toLocaleString("en-IN")}`,
      commissionRate: settings.commissionRate,
      minPayout: settings.minPayout,
      cookieDays: settings.cookieDays,
      affiliates: affiliateData,
      payoutRequests: payoutData,
    });
  } catch (error) {
    console.error("GET AFFILIATE OVERVIEW ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve affiliate overview",
    });
  }
};

// ======================================================
// GET ALL AFFILIATES
// GET /api/affiliate
// ADMIN
// ======================================================

const getAffiliates = async (req, res) => {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status && status.toLowerCase() !== "all") {
      filter.status = new RegExp(
        `^${escapeRegex(status)}$`,
        "i"
      );
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(
        escapeRegex(String(search).trim()),
        "i"
      );

      filter.$or = [
        { partnerName: regex },
        { email: regex },
        { referralCode: regex },
        { affiliateId: regex },
      ];
    }

    const affiliates = await Affiliate.find(filter)
      .populate("user", "name email role status")
      .sort({ createdAt: -1 });

    const data = affiliates.map((affiliate) =>
      affiliate.toContractJSON()
    );

    return res.status(200).json({
      success: true,
      count: data.length,
      affiliates: data,
      data,
    });
  } catch (error) {
    console.error("GET AFFILIATES ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch affiliate partners",
    });
  }
};

// ======================================================
// GET MY AFFILIATE
// GET /api/affiliate/me
// AUTHENTICATED USER
// ======================================================

const getMyAffiliate = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const affiliate = await getAffiliateByUser(userId);

    if (!affiliate) {
      return res.status(200).json({
        success: true,
        enrolled: false,
        affiliate: null,
        data: null,
      });
    }

    const data =
      typeof affiliate.toContractJSON === "function"
        ? affiliate.toContractJSON()
        : affiliate;

    return res.status(200).json({
      success: true,
      enrolled: true,
      affiliate: data,
      data,
    });
  } catch (error) {
    if (/not found|does not exist/i.test(error.message)) {
      return res.status(200).json({
        success: true,
        enrolled: false,
        affiliate: null,
        data: null,
      });
    }

    console.error("GET MY AFFILIATE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch personal affiliate data",
    });
  }
};

// ======================================================
// GET AFFILIATE BY REFERRAL CODE
// GET /api/affiliate/code/:code
// PUBLIC
// ======================================================

const getAffiliateByCode = async (req, res) => {
  try {
    const code = String(req.params.code || "")
      .trim()
      .toUpperCase();

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Referral code is required",
      });
    }

    const affiliate = await getAffiliateByReferralCode(code);

    // Only expose fields required for referral validation.
    const data = {
      affiliateId: affiliate.affiliateId,
      referralCode: affiliate.referralCode,
      commissionRate: affiliate.commissionRate,
      status: affiliate.status,
    };

    return res.status(200).json({
      success: true,
      affiliate: data,
      data,
    });
  } catch (error) {
    return res.status(404).json({
      success: false,
      message: error.message || "Referral code not found",
    });
  }
};

// ======================================================
// GET AFFILIATE BY ID
// GET /api/affiliate/:id
// ADMIN
// ======================================================

const getAffiliateById = async (req, res) => {
  try {
    const affiliate = await findAffiliate(req.params.id);

    if (!affiliate) {
      return res.status(404).json({
        success: false,
        message: "Affiliate partner not found",
      });
    }

    await affiliate.populate("user", "name email role status");

    const data = affiliate.toContractJSON();

    return res.status(200).json({
      success: true,
      affiliate: data,
      data,
    });
  } catch (error) {
    console.error("GET AFFILIATE BY ID ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch affiliate details",
    });
  }
};

// ======================================================
// CREATE AFFILIATE
// POST /api/affiliate
// ADMIN OR AUTHENTICATED USER
// ======================================================

const createAffiliate = async (req, res) => {
  try {
    const loggedInUserId = getUserId(req);

    if (!loggedInUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const settings = await AffiliateSetting.getSettings();

    // Admin must select an existing registered user.
    // Normal users can create only their own affiliate profile.
    const userId = isAdmin(req)
      ? req.body?.userId
      : loggedInUserId;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "Please provide an existing registered user ID",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const commissionRate = isAdmin(req)
      ? Number(
          req.body?.commissionRate ?? settings.commissionRate
        )
      : Number(settings.commissionRate);

    if (
      !Number.isFinite(commissionRate) ||
      commissionRate < 0 ||
      commissionRate > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Commission rate must be between 0% and 100%",
      });
    }

    const user = await User.findById(userId)
      .select("_id name email");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Registered user not found",
      });
    }

    const existingAffiliate = await Affiliate.findOne({
      user: user._id,
    });

    if (existingAffiliate) {
      return res.status(409).json({
        success: false,
        message: "This user is already registered as an affiliate",
      });
    }

    // Use the backend service to create the affiliate.
    const affiliate = await createAffiliateService({
      userId: user._id,
      commissionRate,
    });

    // Optional admin-provided referral code.
    if (isAdmin(req)) {
      const requestedCode = String(
        req.body?.referralCode || req.body?.code || ""
      ).trim().toUpperCase();

      if (requestedCode) {
        if (
          requestedCode.length < 3 ||
          requestedCode.length > 20 ||
          !/^[A-Z0-9_-]+$/.test(requestedCode)
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Referral code must be 3-20 characters (letters, numbers, - or _)",
          });
        }

        const duplicate = await Affiliate.findOne({
          referralCode: requestedCode,
          _id: { $ne: affiliate._id },
        });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            message: "Referral code is already assigned",
          });
        }

        affiliate.referralCode = requestedCode;
        await affiliate.save();
      }

      // New affiliates are active by default.
      if (req.body?.status === "Disabled" || req.body?.isActive === false) {
        await deactivateAffiliate(affiliate._id);
      }
    }

    await affiliate.populate("user", "name email role status");

    const data = affiliate.toContractJSON();

    return res.status(201).json({
      success: true,
      message: "Affiliate profile created successfully",
      affiliate: data,
      data,
    });
  } catch (error) {
    console.error("CREATE AFFILIATE ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to create affiliate profile",
    });
  }
};

// ======================================================
// UPDATE AFFILIATE
// PUT /api/affiliate/:id
// ADMIN
// ======================================================

const updateAffiliate = async (req, res) => {
  try {
    const affiliate = await findAffiliate(req.params.id);

    if (!affiliate) {
      return res.status(404).json({
        success: false,
        message: "Affiliate partner not found",
      });
    }

    const {
      email,
      referralCode,
      commissionRate,
      status,
      isActive,
    } = req.body || {};

    // The affiliate must remain linked to its registered User.
    // Do not replace affiliate.user with a display-name string.
    if (email !== undefined) {
      const user = await User.findById(affiliate.user)
        .select("email");

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Linked registered user not found",
        });
      }

      if (
        String(email).trim().toLowerCase() !==
        String(user.email).trim().toLowerCase()
      ) {
        return res.status(400).json({
          success: false,
          message: "Affiliate email must match the registered user's email",
        });
      }

      affiliate.email = user.email;
    }

    if (referralCode !== undefined) {
      const cleanCode = String(referralCode)
        .trim()
        .toUpperCase();

      if (
        cleanCode.length < 3 ||
        cleanCode.length > 20 ||
        !/^[A-Z0-9_-]+$/.test(cleanCode)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid referral code format",
        });
      }

      const duplicate = await Affiliate.findOne({
        referralCode: cleanCode,
        _id: { $ne: affiliate._id },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "Referral code is already assigned",
        });
      }

      affiliate.referralCode = cleanCode;
    }

    if (commissionRate !== undefined) {
      const rate = Number(commissionRate);

      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        return res.status(400).json({
          success: false,
          message: "Commission rate must be between 0% and 100%",
        });
      }

      affiliate.commissionRate = rate;
    }

    if (isActive !== undefined || status !== undefined) {
      const shouldActivate =
        isActive !== undefined
          ? isActive === true
          : String(status).toLowerCase() === "active";

      affiliate.isActive = shouldActivate;
      affiliate.status = shouldActivate ? "Active" : "Disabled";
    }

    await affiliate.save();
    await affiliate.populate("user", "name email role status");

    const data = affiliate.toContractJSON();

    return res.status(200).json({
      success: true,
      message: "Affiliate partner updated successfully",
      affiliate: data,
      data,
    });
  } catch (error) {
    console.error("UPDATE AFFILIATE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update affiliate partner",
    });
  }
};

// ======================================================
// UPDATE AFFILIATE STATUS
// Compatibility handler for activate/deactivate routes
// ======================================================

const updateAffiliateStatus = async (req, res) => {
  try {
    const { id, action } = req.params;

    const shouldActivate =
      action === "activate" ||
      req.body?.status === "Active" ||
      req.body?.isActive === true;

    const affiliate = shouldActivate
      ? await activateAffiliate(id)
      : await deactivateAffiliate(id);

    const data =
      typeof affiliate.toContractJSON === "function"
        ? affiliate.toContractJSON()
        : affiliate;

    return res.status(200).json({
      success: true,
      message: `Affiliate ${shouldActivate ? "activated" : "deactivated"} successfully`,
      id: affiliate.affiliateId || affiliate._id,
      status: affiliate.status,
      affiliate: data,
      data,
    });
  } catch (error) {
    console.error("UPDATE AFFILIATE STATUS ERROR:", error);

    return res.status(404).json({
      success: false,
      message: error.message || "Failed to update affiliate status",
    });
  }
};

// ======================================================
// AFFILIATE SETTINGS
// ======================================================

const getAffiliateSettings = async (req, res) => {
  try {
    const settings = await AffiliateSetting.getSettings();

    return res.status(200).json({
      success: true,
      settings,
      commissionRate: settings.commissionRate,
      minPayout: settings.minPayout,
      cookieDays: settings.cookieDays,
    });
  } catch (error) {
    console.error("GET AFFILIATE SETTINGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve affiliate settings",
    });
  }
};

const updateAffiliateSettings = async (req, res) => {
  try {
    const settings = await AffiliateSetting.getSettings();

    const { commissionRate, minPayout, cookieDays } = req.body || {};

    if (commissionRate !== undefined) {
      const value = Number(commissionRate);

      if (!Number.isFinite(value) || value < 0 || value > 100) {
        return res.status(400).json({
          success: false,
          message: "Commission rate must be between 0% and 100%",
        });
      }

      settings.commissionRate = value;
    }

    if (minPayout !== undefined) {
      const value = Number(minPayout);

      if (!Number.isFinite(value) || value < 1) {
        return res.status(400).json({
          success: false,
          message: "Minimum payout must be at least ₹1",
        });
      }

      settings.minPayout = value;
    }

    if (cookieDays !== undefined) {
      const value = Number(cookieDays);

      if (!Number.isInteger(value) || value < 1) {
        return res.status(400).json({
          success: false,
          message: "Cookie tracking window must be at least 1 day",
        });
      }

      settings.cookieDays = value;
    }

    await settings.save();

    return res.status(200).json({
      success: true,
      message: "Affiliate settings saved successfully",
      settings,
      commissionRate: settings.commissionRate,
      minPayout: settings.minPayout,
      cookieDays: settings.cookieDays,
    });
  } catch (error) {
    console.error("UPDATE AFFILIATE SETTINGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update affiliate settings",
    });
  }
};

// ======================================================
// GET PAYOUT REQUESTS
// GET /api/affiliate/payouts
// ======================================================

const getPayoutRequests = async (req, res) => {
  try {
    const filter = {};
    const { status } = req.query;

    if (!isAdmin(req)) {
      const userId = getUserId(req);

      const affiliate = await Affiliate.findOne({
        user: userId,
      }).select("_id");

      if (!affiliate) {
        return res.status(200).json({
          success: true,
          count: 0,
          payoutRequests: [],
          data: [],
        });
      }

      filter.affiliateId = affiliate._id;
    }

    if (status && status.toLowerCase() !== "all") {
      filter.status = new RegExp(
        `^${escapeRegex(status)}$`,
        "i"
      );
    }

    const requests = await AffiliatePayout.find(filter)
      .sort({ createdAt: -1 });

    const data = requests.map((payout) =>
      payout.toContractJSON()
    );

    return res.status(200).json({
      success: true,
      count: data.length,
      payoutRequests: data,
      data,
    });
  } catch (error) {
    console.error("GET PAYOUT REQUESTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payout requests",
    });
  }
};

// ======================================================
// REQUEST PAYOUT
// POST /api/affiliate/payout
// ======================================================

const requestPayout = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { affiliateId, amount, method } = req.body || {};

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    let affiliate;

    if (isAdmin(req) && affiliateId) {
      affiliate = await findAffiliate(affiliateId);
    } else {
      affiliate = await Affiliate.findOne({
        user: userId,
      });
    }

    if (!affiliate) {
      return res.status(404).json({
        success: false,
        message: "Affiliate partner account not found",
      });
    }

    if (
      !isAdmin(req) &&
      String(affiliate.user) !== String(userId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only request payouts for your own affiliate account",
      });
    }

    if (!affiliate.isActive || affiliate.status !== "Active") {
      return res.status(400).json({
        success: false,
        message: "Affiliate account is disabled",
      });
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please specify a valid payout amount",
      });
    }

    const settings = await AffiliateSetting.getSettings();

    if (numericAmount < settings.minPayout) {
      return res.status(400).json({
        success: false,
        message: `Minimum payout amount is ₹${settings.minPayout}`,
      });
    }

    // pendingEarnings is the authoritative unpaid commission balance.
    const pendingRequests = await AffiliatePayout.find({
      affiliateId: affiliate._id,
      status: "Pending",
    }).select("amount");

    const alreadyRequested = pendingRequests.reduce(
      (total, payout) => total + Number(payout.amount || 0),
      0
    );

    const availableBalance = Math.max(
      0,
      Number(affiliate.pendingEarnings || 0) - alreadyRequested
    );

    if (numericAmount > availableBalance) {
      return res.status(400).json({
        success: false,
        message: `Requested amount exceeds available unpaid balance of ₹${availableBalance.toFixed(2)}`,
      });
    }

    const linkedUser = await User.findById(affiliate.user)
      .select("_id name email");

    if (!linkedUser) {
      return res.status(404).json({
        success: false,
        message: "Linked registered user not found",
      });
    }

    const payout = await AffiliatePayout.create({
      affiliateId: affiliate._id,
      userId: linkedUser._id,
      user: linkedUser.name,
      email: linkedUser.email,
      amount: numericAmount,
      method: String(method || "UPI").trim(),
      status: "Pending",
    });

    const data = payout.toContractJSON();

    return res.status(201).json({
      success: true,
      message: "Payout request submitted successfully",
      payout: data,
      data,
    });
  } catch (error) {
    console.error("REQUEST PAYOUT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit payout request",
    });
  }
};

// ======================================================
// APPROVE PAYOUT
// POST/PATCH /api/affiliate/payout/:id/approve
//
// IMPORTANT:
// markEarningsPaid credits the user's internal wallet.
// Do not use this for an external UPI/bank transfer.
// ======================================================

const approvePayout = async (req, res) => {
  try {
    const payout = mongoose.Types.ObjectId.isValid(req.params.id)
      ? await AffiliatePayout.findById(req.params.id)
      : await AffiliatePayout.findOne({
          payoutId: req.params.id,
        });

    if (!payout) {
      return res.status(404).json({
        success: false,
        message: "Payout request not found",
      });
    }

    if (payout.status !== "Pending") {
      return res.status(400).json({
        success: false,
        message: `Payout has already been ${payout.status.toLowerCase()}`,
      });
    }

    const isWalletPayout = String(payout.method || "")
      .toLowerCase()
      .includes("wallet");

    if (!isWalletPayout) {
      return res.status(400).json({
        success: false,
        message:
          "This payout uses an external payment method. Complete and verify the bank/UPI transfer using the external payout workflow before marking it paid.",
      });
    }

    const result = await markEarningsPaid({
      affiliateId: payout.affiliateId,
      amount: Number(payout.amount),
      payoutReference: payout.payoutId,
    });

    payout.status = "Approved";
    payout.processedAt = new Date();
    payout.transactionRef = payout.payoutId;

    await payout.save();

    const data = payout.toContractJSON();

    return res.status(200).json({
      success: true,
      message: "Wallet payout approved successfully",
      payout: data,
      transactionRef: payout.transactionRef,
      affiliate: result,
    });
  } catch (error) {
    console.error("APPROVE PAYOUT ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to approve payout",
    });
  }
};

// ======================================================
// REJECT PAYOUT
// POST/PATCH /api/affiliate/payout/:id/reject
// ======================================================

const rejectPayout = async (req, res) => {
  try {
    const payout = mongoose.Types.ObjectId.isValid(req.params.id)
      ? await AffiliatePayout.findById(req.params.id)
      : await AffiliatePayout.findOne({
          payoutId: req.params.id,
        });

    if (!payout) {
      return res.status(404).json({
        success: false,
        message: "Payout request not found",
      });
    }

    if (payout.status !== "Pending") {
      return res.status(400).json({
        success: false,
        message: `Payout has already been ${payout.status.toLowerCase()}`,
      });
    }

    payout.status = "Rejected";
    payout.rejectionReason = String(
      req.body?.reason ||
      req.body?.rejectionReason ||
      "Rejected by admin"
    ).trim();

    payout.processedAt = new Date();

    await payout.save();

    const data = payout.toContractJSON();

    return res.status(200).json({
      success: true,
      message: "Payout request rejected",
      payout: data,
      data,
    });
  } catch (error) {
    console.error("REJECT PAYOUT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject payout request",
    });
  }
};

// ======================================================
// RECORD REFERRAL CLICK
// POST /api/affiliate/referral
// PUBLIC
// This records a click, not a registered referral.
// ======================================================

const recordReferral = async (req, res) => {
  try {
    const code = String(
      req.body?.code || req.body?.referralCode || ""
    ).trim().toUpperCase();

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Referral code is required",
      });
    }

    const affiliate = await Affiliate.findOne({
      referralCode: code,
      isActive: true,
      status: "Active",
    });

    if (!affiliate) {
      return res.status(404).json({
        success: false,
        message: "Active referral code not found",
      });
    }

    affiliate.referralCount =
      Number(affiliate.referralCount || 0) + 1;

    affiliate.totalReferrals =
      Number(affiliate.totalReferrals || 0) + 1;

    await affiliate.save();

    return res.status(200).json({
      success: true,
      message: "Referral click recorded successfully",
      referralCount: affiliate.referralCount,
    });
  } catch (error) {
    console.error("RECORD REFERRAL ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to record referral",
    });
  }
};

// ======================================================
// REGISTER REFERRAL
// POST /api/affiliate/referral/register
// AUTHENTICATED USER
// ======================================================

const addReferralController = async (req, res) => {
  try {
    const referredUserId = getUserId(req);
    const referralCode = req.body?.referralCode;

    if (!referredUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const affiliate = await addReferral({
      referralCode,
      referredUserId,
    });

    return res.status(200).json({
      success: true,
      message: "Referral registered successfully",
      data: affiliate,
    });
  } catch (error) {
    console.error("ADD REFERRAL ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to register referral",
    });
  }
};

// ======================================================
// ADD COMMISSION
// POST /api/affiliate/commission
// ADMIN
// ======================================================

const addCommissionController = async (req, res) => {
  try {
    const {
      affiliateId,
      orderId,
      orderAmount,
    } = req.body || {};

    if (!affiliateId || !orderId) {
      return res.status(400).json({
        success: false,
        message: "Affiliate ID and order ID are required",
      });
    }

    const result = await addCommission({
      affiliateId,
      orderId,
      orderAmount: Number(orderAmount),
    });

    return res.status(200).json({
      success: true,
      message: "Affiliate commission added successfully",
      data: {
        commission: result.commission,
        affiliate: result.affiliate,
      },
    });
  } catch (error) {
    console.error("ADD AFFILIATE COMMISSION ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to add commission",
    });
  }
};

// ======================================================
// LEGACY COMMISSION ENDPOINT
// Requires orderId; never accepts client-supplied commission.
// ======================================================

const recordCommission = async (req, res) => {
  try {
    const code = String(
      req.body?.code || req.body?.referralCode || ""
    ).trim().toUpperCase();

    const { orderId, orderAmount } = req.body || {};

    if (!code || !orderId) {
      return res.status(400).json({
        success: false,
        message: "Referral code and order ID are required",
      });
    }

    const affiliate = await Affiliate.findOne({
      referralCode: code,
      isActive: true,
      status: "Active",
    });

    if (!affiliate) {
      return res.status(404).json({
        success: false,
        message: "Active affiliate referral code not found",
      });
    }

    const result = await addCommission({
      affiliateId: affiliate._id,
      orderId,
      orderAmount: Number(orderAmount),
    });

    return res.status(200).json({
      success: true,
      message: "Affiliate commission recorded successfully",
      commission: result.commission,
      affiliate: result.affiliate,
      data: result,
    });
  } catch (error) {
    console.error("RECORD COMMISSION ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to record commission",
    });
  }
};

// ======================================================
// MARK EARNINGS PAID
// ADMIN
// ======================================================

const markEarningsPaidController = async (req, res) => {
  try {
    const {
      affiliateId,
      amount,
      payoutReference,
    } = req.body || {};

    const affiliate = await markEarningsPaid({
      affiliateId,
      amount: Number(amount),
      payoutReference,
    });

    return res.status(200).json({
      success: true,
      message: "Affiliate earnings marked as paid",
      data: affiliate,
    });
  } catch (error) {
    console.error("MARK AFFILIATE EARNINGS PAID ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to mark earnings as paid",
    });
  }
};

// ======================================================
// DEACTIVATE AFFILIATE
// ======================================================

const deactivateAffiliateController = async (req, res) => {
  try {
    const affiliate = await deactivateAffiliate(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Affiliate deactivated successfully",
      data: affiliate,
    });
  } catch (error) {
    console.error("DEACTIVATE AFFILIATE ERROR:", error);

    return res.status(404).json({
      success: false,
      message: error.message || "Failed to deactivate affiliate",
    });
  }
};

// ======================================================
// ACTIVATE AFFILIATE
// ======================================================

const activateAffiliateController = async (req, res) => {
  try {
    const affiliate = await activateAffiliate(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Affiliate activated successfully",
      data: affiliate,
    });
  } catch (error) {
    console.error("ACTIVATE AFFILIATE ERROR:", error);

    return res.status(404).json({
      success: false,
      message: error.message || "Failed to activate affiliate",
    });
  }
};

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  getAffiliateOverview,
  getAffiliates,
  getMyAffiliate,
  getAffiliateByCode,
  getAffiliateById,
  createAffiliate,
  updateAffiliate,
  updateAffiliateStatus,
  getAffiliateSettings,
  updateAffiliateSettings,
  getPayoutRequests,
  requestPayout,
  approvePayout,
  rejectPayout,
  recordReferral,
  recordCommission,

  // Backend service-compatible handlers
  addReferralController,
  addCommissionController,
  markEarningsPaidController,
  deactivateAffiliateController,
  activateAffiliateController,
};
