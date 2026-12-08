import { FaWhatsapp } from "react-icons/fa";

const WHATSAPP_SUPPORT_NUMBER = "+91 98765 43210";
const SUPPORT_MESSAGE =
  "Hello, I need support with my Gromage SMM Panel account.";

function WhatsAppButton() {
  const normalizedNumber = WHATSAPP_SUPPORT_NUMBER.replace(/[\s+\-().]/g, "");
  const whatsappUrl = `https://wa.me/${normalizedNumber}?text=${encodeURIComponent(
    SUPPORT_MESSAGE
  )}`;

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp Support"
      title="Chat with Support on WhatsApp"
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white p-3.5 sm:px-4 sm:py-3 shadow-lg shadow-emerald-600/30 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
    >
      <FaWhatsapp className="text-2xl sm:text-xl shrink-0" />
      <span className="hidden sm:inline text-xs font-bold tracking-wide">
        WhatsApp Support
      </span>
    </a>
  );
}

export default WhatsAppButton;
