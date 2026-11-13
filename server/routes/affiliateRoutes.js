
const express = require("express");

const {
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
  addReferralController,
  addCommissionController,
  markEarningsPaidController,
  deactivateAffiliateController,
  activateAffiliateController,
} = require("../controllers/affiliateController");

const {
  authenticate,
  authorizeAdmin,
} = require("../middleware/authMiddleware");

const router = express.Router();

// Public referral-code lookup
router.get("/code/:code", getAffiliateByCode);

// Admin overview and settings
router.get("/data", authenticate, authorizeAdmin, getAffiliateOverview);
router.get("/overview", authenticate, authorizeAdmin, getAffiliateOverview);

router.get("/settings", authenticate, authorizeAdmin, getAffiliateSettings);
router.put("/settings", authenticate, authorizeAdmin, updateAffiliateSettings);

// Authenticated affiliate profile
router.get("/me", authenticate, getMyAffiliate);
router.post("/", authenticate, createAffiliate);

// Referral tracking
router.post("/referral", recordReferral);
router.post("/referral/register", authenticate, addReferralController);

// Admin commission processing
router.post("/commission", authenticate, authorizeAdmin, addCommissionController);
router.post("/earnings/paid", authenticate, authorizeAdmin, markEarningsPaidController);

// Payout requests
router.get("/payouts", authenticate, getPayoutRequests);
router.post("/payout", authenticate, requestPayout);

router.post("/payout/:id/approve", authenticate, authorizeAdmin, approvePayout);
router.patch("/payout/:id/approve", authenticate, authorizeAdmin, approvePayout);

router.post("/payout/:id/reject", authenticate, authorizeAdmin, rejectPayout);
router.patch("/payout/:id/reject", authenticate, authorizeAdmin, rejectPayout);

// Affiliate activation/deactivation
router.patch(
  "/:id/activate",
  authenticate,
  authorizeAdmin,
  activateAffiliateController
);

router.patch(
  "/:id/deactivate",
  authenticate,
  authorizeAdmin,
  deactivateAffiliateController
);

// Admin affiliate management
router.get("/", authenticate, authorizeAdmin, getAffiliates);
router.get("/:id", authenticate, authorizeAdmin, getAffiliateById);
router.put("/:id", authenticate, authorizeAdmin, updateAffiliate);

module.exports = router;
