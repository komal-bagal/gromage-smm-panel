/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useEffect, useCallback } from "react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import Modal from "../../components/ui/Modal";
import adminService from "../../services/adminService";

function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [loadingThread, setLoadingThread] = useState(false);

  const [formData, setFormData] = useState({
    subject: "",
    priority: "Medium",
    message: "",
  });

  const fetchUserTickets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.getUserTickets();
      setTickets(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch tickets:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUserTickets();
  }, [fetchUserTickets]);

  const handleOpenTicket = async (ticket) => {
    setSelectedTicket(ticket);
    setLoadingThread(true);
    try {
      const details = await adminService.getTicketDetails(ticket.id || ticket._id);
      if (details) {
        setSelectedTicket(details);
        setTickets((prev) =>
          prev.map((t) =>
            (t.id || t._id) === (details.id || details._id)
              ? { ...t, ...details }
              : t
          )
        );
      }
    } catch (err) {
      console.error("Failed to fetch ticket details:", err);
    } finally {
      setLoadingThread(false);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMessage(null);

    const cleanSubject = formData.subject.trim();
    const cleanMessage = formData.message.trim();

    if (!cleanSubject) {
      setStatusMessage({ type: "error", text: "Please enter a ticket subject." });
      return;
    }
    if (!cleanMessage) {
      setStatusMessage({ type: "error", text: "Please enter a message describing your issue." });
      return;
    }

    setSubmitting(true);
    try {
      const created = await adminService.createTicket({
        subject: cleanSubject,
        priority: formData.priority,
        message: cleanMessage,
        department: "General",
      });

      setTickets((prev) => [created, ...prev]);
      setFormData({
        subject: "",
        priority: "Medium",
        message: "",
      });
      setStatusMessage({
        type: "success",
        text: `Support ticket #${created.id} submitted successfully! Our support staff will review it shortly.`,
      });
    } catch (err) {
      console.error("Submit ticket error:", err);
      setStatusMessage({
        type: "error",
        text: err?.response?.data?.message || "Failed to submit support ticket. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      {/* Page Title */}
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-5 sm:mb-8">
        Support Tickets
      </h1>

      {/* Create Ticket */}
      <div className="bg-white rounded-xl shadow p-4 sm:p-6 mb-5 sm:mb-8">
        <h2 className="text-lg sm:text-xl font-semibold mb-5">
          Create Ticket
        </h2>

        {statusMessage && (
          <div
            className={`p-3 rounded-lg mb-4 text-sm font-medium ${
              statusMessage.type === "success"
                ? "bg-green-50 text-green-700 border border-green-200"
                : "bg-red-50 text-red-700 border border-red-200"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Subject */}
          <div>
            <label className="block mb-2 font-medium">
              Subject
            </label>
            <input
              type="text"
              placeholder="Enter Subject"
              value={formData.subject}
              onChange={(e) => handleInputChange("subject", e.target.value)}
              className="w-full border rounded-lg p-2 sm:p-3 text-sm sm:text-base outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          {/* Priority */}
          <div>
            <label className="block mb-2 font-medium">
              Priority
            </label>
            <select
              value={formData.priority}
              onChange={(e) => handleInputChange("priority", e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2 sm:p-3 text-sm sm:text-base outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900 font-medium cursor-pointer"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>

          {/* Message */}
          <div>
            <label className="block mb-2 font-medium">
              Message
            </label>
            <textarea
              rows="5"
              placeholder="Write your issue..."
              value={formData.message}
              onChange={(e) => handleInputChange("message", e.target.value)}
              className="w-full border rounded-lg p-2 sm:p-3 text-sm sm:text-base outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              required
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-8 py-3 rounded-lg transition"
          >
            {submitting ? "Submitting..." : "Submit Ticket"}
          </button>
        </form>
      </div>

      {/* Ticket History */}
      <div className="bg-white rounded-xl shadow p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-semibold mb-4 sm:mb-5">
          Ticket History
        </h2>

        {/* Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] border-collapse">
            <thead>
              <tr className="bg-gray-100">
                <th className="text-left p-3">Ticket ID</th>
                <th className="text-left p-3">Subject</th>
                <th className="text-left p-3">Priority</th>
                <th className="text-left p-3">Status</th>
                <th className="text-left p-3">Date</th>
                <th className="text-left p-3">Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-6 text-gray-500">
                    Loading support tickets...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-8 text-gray-500 font-medium">
                    No support tickets found. Create your first ticket above.
                  </td>
                </tr>
              ) : (
                tickets.map((ticket) => (
                  <tr
                    key={ticket.id || ticket._id}
                    onClick={() => handleOpenTicket(ticket)}
                    className="border-b hover:bg-gray-50 cursor-pointer"
                  >
                    <td className="p-3 font-semibold text-blue-600">
                      {ticket.id || ticket.ticketId}
                    </td>
                    <td className="p-3 font-medium text-gray-800">{ticket.subject}</td>
                    <td className="p-3">{ticket.priority}</td>

                    <td className="p-3">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-sm text-white whitespace-nowrap ${
                          ticket.status === "Open"
                            ? "bg-green-500"
                            : ticket.status === "Pending"
                            ? "bg-yellow-500"
                            : ticket.status === "Answered"
                            ? "bg-blue-500"
                            : "bg-red-500"
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </td>

                    <td className="p-3 whitespace-nowrap text-gray-600">
                      {ticket.date || ticket.createdAt?.split(" ")[0] || "Recent"}
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenTicket(ticket);
                        }}
                        className="text-sm font-medium text-blue-600 hover:underline cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Hint */}
        <p className="text-xs text-gray-400 mt-3 md:hidden">
          ← Swipe to see more ticket details →
        </p>
      </div>

      {/* Ticket Conversation Modal */}
      <Modal
        isOpen={!!selectedTicket}
        onClose={() => setSelectedTicket(null)}
        title={
          selectedTicket
            ? `#${selectedTicket.id || selectedTicket.ticketId} - ${selectedTicket.subject}`
            : ""
        }
        subtitle={
          selectedTicket
            ? `Priority: ${selectedTicket.priority} • Status: ${selectedTicket.status} • Created: ${
                selectedTicket.date || selectedTicket.createdAt || "Recent"
              }`
            : ""
        }
        size="2xl"
        footer={
          <button
            type="button"
            onClick={() => setSelectedTicket(null)}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer"
          >
            Close
          </button>
        }
      >
        {selectedTicket && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-gray-500">Department:</span>
                <span className="px-2 py-0.5 bg-white border border-gray-300 rounded font-semibold text-gray-800">
                  {selectedTicket.department || "General"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-gray-500">Status:</span>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs text-white ${
                    selectedTicket.status === "Open"
                      ? "bg-green-500"
                      : selectedTicket.status === "Pending"
                      ? "bg-yellow-500"
                      : selectedTicket.status === "Answered"
                      ? "bg-blue-500"
                      : "bg-red-500"
                  }`}
                >
                  {selectedTicket.status}
                </span>
              </div>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 max-h-96 min-h-[160px] overflow-y-auto space-y-3">
              {loadingThread && (!selectedTicket.messages || selectedTicket.messages.length === 0) ? (
                <div className="py-8 text-center text-xs text-gray-500">
                  Loading conversation history...
                </div>
              ) : !selectedTicket.messages || selectedTicket.messages.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">
                  No conversation history available.
                </div>
              ) : (
                selectedTicket.messages.map((msg, idx) => {
                  const isAdminMsg = msg.role === "admin";
                  return (
                    <div
                      key={msg.id || msg._id || idx}
                      className={`flex flex-col ${isAdminMsg ? "items-end" : "items-start"}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[11px] text-gray-500">
                        <span className="font-bold text-gray-800">
                          {msg.sender || (isAdminMsg ? "Support Staff (Admin)" : selectedTicket.user || "You")}
                        </span>
                        {isAdminMsg && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-semibold">
                            Admin
                          </span>
                        )}
                        <span>•</span>
                        <span>{msg.time || "Recent"}</span>
                      </div>
                      <div
                        className={`p-3.5 rounded-2xl text-xs sm:text-sm max-w-[85%] leading-relaxed whitespace-pre-wrap ${
                          isAdminMsg
                            ? "bg-blue-600 text-white rounded-br-xs shadow-xs"
                            : "bg-white text-gray-800 border border-gray-200 rounded-bl-xs shadow-xs"
                        }`}
                      >
                        {msg.text && <div>{msg.text}</div>}

                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mt-2 space-y-1 pt-2 border-t border-black/10 text-xs">
                            {msg.attachments.map((att, attIdx) => (
                              <div key={att.id || attIdx} className="flex items-center justify-between gap-2">
                                <span className="truncate font-medium">
                                  {att.name} {att.size ? `(${att.size})` : ""}
                                </span>
                                {att.url &&
                                  (att.url.startsWith("http://") || att.url.startsWith("https://")) && (
                                    <a
                                      href={att.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`underline shrink-0 ${
                                        isAdminMsg ? "text-blue-100" : "text-blue-600"
                                      }`}
                                    >
                                      Open
                                    </a>
                                  )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}

export default Tickets;
