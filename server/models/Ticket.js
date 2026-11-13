
const mongoose = require("mongoose");

// ======================================================
// ATTACHMENT SCHEMA
// ======================================================

const attachmentSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      default: () =>
        `ATT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 255,
      default: "",
    },
    size: {
      type: String,
      default: "0 KB",
    },
    sizeBytes: {
      type: Number,
      default: 0,
      max: 10 * 1024 * 1024,
    },
    type: {
      type: String,
      default: "application/octet-stream",
    },
    extension: {
      type: String,
      default: "",
      lowercase: true,
      trim: true,
    },
    uploadedBy: {
      type: String,
      default: "User",
    },
    uploadedAt: {
      type: String,
      default: () =>
        new Date().toISOString().replace("T", " ").slice(0, 16),
    },
    url: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

// ======================================================
// LEGACY EMBEDDED MESSAGE SCHEMA
// New replies use the separate TicketMessage model.
// ======================================================

const messageSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      default: () => String(Date.now()),
    },
    sender: {
      type: String,
      default: "",
      trim: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    text: {
      type: String,
      default: "",
      trim: true,
      maxlength: 5000,
    },
    time: {
      type: String,
      default: () =>
        new Date().toISOString().replace("T", " ").slice(0, 16),
    },
    attachments: [attachmentSchema],
  },
  { timestamps: true }
);

// ======================================================
// TICKET SCHEMA
// ======================================================

const ticketSchema = new mongoose.Schema(
  {
    // Backend ticket number
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },

    // Frontend compatibility ID
    ticketId: {
      type: String,
      default: undefined,
      trim: true,
      sparse: true,
      unique: true,
    },

    // User reference
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Frontend compatibility fields
    user: {
      type: String,
      default: "",
      trim: true,
    },
    email: {
      type: String,
      default: "",
      lowercase: true,
      trim: true,
    },

    // Ticket subject
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200,
    },

    // Backend category
    category: {
      type: String,
      enum: [
        "order",
        "payment",
        "account",
        "service",
        "wallet",
        "affiliate",
        "technical",
        "other",
      ],
      default: "other",
      index: true,
    },

    // Frontend compatibility department
    department: {
      type: String,
      enum: [
        "Orders",
        "Payments",
        "API",
        "General",
        "Support",
        "Other",
      ],
      default: "General",
    },

    // Ticket priority
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
      index: true,
    },

    // Ticket status
    status: {
      type: String,
      enum: [
        "open",
        "pending",
        "in_progress",
        "resolved",
        "closed",
      ],
      default: "open",
      index: true,
    },

    // Related order
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },

    // Assigned admin/staff
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    // Last message preview
    lastMessage: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },

    // Closed information
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Legacy embedded messages retained for compatibility.
    // New messages are stored in TicketMessage.
    messages: {
      type: [messageSchema],
      default: [],
    },

    // Ticket attachments
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// ======================================================
// INDEXES
// ======================================================

ticketSchema.index({
  userId: 1,
  createdAt: -1,
});

ticketSchema.index({
  status: 1,
  priority: 1,
  createdAt: -1,
});

ticketSchema.index({
  assignedTo: 1,
  status: 1,
  createdAt: -1,
});

// ======================================================
// TICKET ID GENERATION
// ======================================================

ticketSchema.pre("validate", function () {
  if (!this.ticketId && this.ticketNumber) {
    this.ticketId = this.ticketNumber;
  }
});

// ======================================================
// FRONTEND CONTRACT FORMAT
// ======================================================

ticketSchema.methods.toContractJSON = function () {
  const obj = this.toObject();

  const createdDate = this.createdAt
    ? new Date(this.createdAt)
    : new Date();

  const dateFormatted = createdDate.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const createdAtFormatted = createdDate
    .toISOString()
    .replace("T", " ")
    .slice(0, 16);

  const lastUpdatedFormatted = this.updatedAt
    ? new Date(this.updatedAt)
        .toISOString()
        .replace("T", " ")
        .slice(0, 16)
    : "Just now";

  return {
    ...obj,
    id: this.ticketId || this.ticketNumber || String(this._id),
    _id: this._id,
    userId: String(this.userId || ""),
    user: this.user,
    email: this.email,
    subject: this.subject,
    department: this.department,
    category: this.category,
    priority: this.priority,
    status: this.status,
    assignedTo: this.assignedTo,
    messagesCount: this.messages ? this.messages.length : 0,
    messages: this.messages || [],
    attachments: this.attachments || [],
    lastUpdated: lastUpdatedFormatted,
    createdAt: createdAtFormatted,
    date: dateFormatted,
  };
};

// ======================================================
// MODEL
// ======================================================

const Ticket =
  mongoose.models.Ticket || mongoose.model("Ticket", ticketSchema);

module.exports = Ticket;
