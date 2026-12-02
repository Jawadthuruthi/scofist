import Link from "next/link";
import { Instagram, MessageCircle, Youtube, Mail, Phone, MapPin, GraduationCap } from "lucide-react";

/**
 * PublicFooter - Dignified Collegiate Footer
 * Clean architectural columns, accurate typography, verified contact points.
 */
export default function Footer({
  settings,
  institutionName,
}) {
  const ensureAbsoluteUrl = (url) => {
    if (!url) return "";
    const trimmed = url.trim();
    if (!trimmed) return "";
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("mailto:") ||
      trimmed.startsWith("tel:")
    ) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  const name = institutionName || settings?.institution?.name || "Sa-adiya College of Integrated Studies";

  const address = settings?.institution?.address || "Sa-adabad, Deli, P.O Kalanad, Kasaragod, Kerala 671317";
  const email = settings?.institution?.contact?.email || settings?.institution?.email || "sdcvalley13@gmail.com";
  const phone = settings?.institution?.contact?.primaryPhone || settings?.institution?.primaryPhone || "+91 89432 64498";

  const whatsapp = ensureAbsoluteUrl(settings?.institution?.contact?.whatsappChannel) || "https://whatsapp.com";
  const youtube = ensureAbsoluteUrl(settings?.institution?.contact?.youtube) || "https://youtube.com/@saadiyacollege";
  const instagram = ensureAbsoluteUrl(settings?.institution?.contact?.instagram) || "https://instagram.com/jawad_thuruthi";

  const quickLinks = [
    { href: "https://www.sa-adiya.org", label: "Sa-adiya", external: true },
    { href: "/articles", label: "Articles" },
    { href: "/college-gallery", label: "Gallery" },
    { href: "/updates", label: "Updates" },
  ];

  const socialLinks = [
    { href: whatsapp, label: "WhatsApp", Icon: MessageCircle },
    { href: youtube, label: "YouTube", Icon: Youtube },
    { href: instagram, label: "Instagram", Icon: Instagram },
  ];

  return (
    <footer className="relative bg-[#0a1a0f] text-[#b0bfb3] pt-14 pb-8 px-4 sm:px-6 md:px-12 mt-auto">
      <div className="max-w-5xl mx-auto">
        {/* Top: Brand + Contact | Quick Links | Connect */}
        <div className="grid grid-cols-2 md:grid-cols-12 gap-8 md:gap-10 pb-10 border-b border-white/[0.08]">
          {/* Column 1: Brand + Contact */}
          <div className="col-span-2 md:col-span-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-900/60 border border-emerald-700/40 flex items-center justify-center text-emerald-400 shrink-0">
                <GraduationCap className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white leading-snug">{name}</h3>
                <span className="text-xs text-[#7a9080] font-medium block">
                  Under Jamia Sa-adiya Arabia · Founded 2006
                </span>
              </div>
            </div>

            <address className="not-italic space-y-2 text-xs text-[#9aada0]">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-emerald-500 shrink-0" strokeWidth={1.5} />
                <a href={`mailto:${email}`} className="hover:text-white transition-colors">
                  {email}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" strokeWidth={1.5} />
                <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} className="hover:text-white transition-colors">
                  {phone}
                </a>
              </div>
            </address>
          </div>

          {/* Column 2: Quick Links */}
          <nav className="col-span-1 md:col-span-3 space-y-3" aria-label="Footer Navigation">
            <h4 className="text-xs font-bold text-white uppercase tracking-widest">
              Quick Links
            </h4>
            <ul className="space-y-2 text-sm">
              {quickLinks.map(({ href, label, external }) => (
                <li key={href}>
                  {external ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#9aada0] hover:text-white transition-colors"
                    >
                      {label}
                    </a>
                  ) : (
                    <Link
                      href={href}
                      className="text-[#9aada0] hover:text-white transition-colors"
                    >
                      {label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 3: Connect */}
          <div className="col-span-1 md:col-span-3 space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-widest">
              Connect
            </h4>
            <div className="flex flex-col gap-2.5 text-sm">
              {socialLinks.map(({ href, label, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex items-center gap-2 text-[#9aada0] hover:text-white transition-colors"
                >
                  <Icon className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={1.5} />
                  <span>{label}</span>
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom colophon */}
        <div className="pt-6 flex items-center justify-center text-center text-xs text-[#56705e]">
          <p>{`© ${new Date().getFullYear()} ${name}. All rights reserved.`}</p>
        </div>
      </div>
    </footer>
  );
}


