
const express = require("express");

const {
  createTicket,
  getMyTickets,
  getTicketById,
  replyToTicket,
  closeTicket,
  getAllTickets,
  getTicketCounts,
  updateTicketStatus,
  updateTicketPriority,
  assignTicket,
} = require("../controllers/ticketController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Admin routes
router.get("/admin/all", authMiddleware, getAllTickets);
router.get("/admin/counts", authMiddleware, getTicketCounts);

// Ticket counts
router.get("/counts", authMiddleware, getTicketCounts);

// User tickets
router.get("/", authMiddleware, getMyTickets);
router.get("/my", authMiddleware, getMyTickets);

// Create ticket
router.post("/", authMiddleware, createTicket);

// Ticket details and replies
router.get("/:id", authMiddleware, getTicketById);
router.post("/:id/reply", authMiddleware, replyToTicket);

// Ticket management
router.patch("/:id/close", authMiddleware, closeTicket);
router.patch("/:id/status", authMiddleware, updateTicketStatus);
router.patch("/:id/priority", authMiddleware, updateTicketPriority);
router.patch("/:id/assign", authMiddleware, assignTicket);

module.exports = router;
