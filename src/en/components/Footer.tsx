import React from "react";
import { Mail, MapPin, Navigation } from "lucide-react";
import { useTranslation } from "react-i18next";
import { i18nEn } from "../i18n";
import { AppLogo } from "./AppLogo";
import { Reveal } from "./motion";
import footerBg from "../assets/images/hero_campus.webp";

interface FooterProps {
  onNavigate: (tab: string) => void;
}

const MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=Campus+d%27Eyang+La+Lobo+La+Lekie";

const WhatsAppIcon: React.FC<{ className?: string }> = ({
  className = "w-4 h-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.888 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { t } = useTranslation(undefined, { i18n: i18nEn });
  const usefulLinks: Array<{ label: string; tab: string }> = [
    { label: t("nav.home"), tab: "home" },
    { label: t("nav.subjects"), tab: "subjects" },
    { label: t("nav.exams"), tab: "exams" },
    { label: t("nav.contribute"), tab: "contribute" },
    { label: t("nav.settings"), tab: "settings" },
  ];

  return (
    <footer className="relative overflow-hidden text-slate-200">
      <div className="absolute inset-0" aria-hidden>
        <img
          src={footerBg}
          alt=""
          className="w-full h-full object-cover object-center animate-isj-footer-zoom"
        />
        <div className="absolute inset-0 bg-slate-950/75" />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/40 to-slate-950/90" />
      </div>

      <div className="relative min-h-0 md:min-h-[55vh] flex flex-col">
        <div className="flex-1 flex items-center w-full">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 w-full">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10">
              <Reveal>
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <AppLogo size="md" variant="dark" showSubtitle={false} />
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-extrabold text-emerald-300">
                      Inge1 EN
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
                    {t("footer.tagline")}
                  </p>
                </div>
              </Reveal>

              <Reveal delay={0.1}>
                <div className="space-y-3.5 sm:space-y-4">
                  <h4 className="text-white font-extrabold text-xs sm:text-sm tracking-widest uppercase">
                    Contact Us
                  </h4>
                  <ul className="space-y-2.5 sm:space-y-3 text-xs sm:text-sm">
                    <li>
                      <a
                        href="https://wa.me/237650897459?text=Hello%20Revisio%2C%20I%20am%20contacting%20you%20about%20Inge1%20EN%20past%20papers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex flex-wrap items-center gap-x-2.5 gap-y-1 hover:text-white transition-colors cursor-pointer"
                        title="Send a WhatsApp message (+237 6 50 89 74 59)"
                      >
                        <WhatsAppIcon className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="font-bold group-hover:text-emerald-300 transition-colors">
                          +237 6 50 89 74 59
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          WhatsApp
                        </span>
                      </a>
                    </li>
                    <li>
                      <a
                        href="https://wa.me/237658965383?text=Hello%20Revisio%2C%20I%20am%20contacting%20you%20about%20Inge1%20EN%20past%20papers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex flex-wrap items-center gap-x-2.5 gap-y-1 hover:text-white transition-colors cursor-pointer"
                        title="Send a WhatsApp message (+237 658 96 53 83)"
                      >
                        <WhatsAppIcon className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="font-bold group-hover:text-emerald-300 transition-colors">
                          +237 658 96 53 83
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          WhatsApp
                        </span>
                      </a>
                    </li>
                    <li>
                      <a
                        href="mailto:tchapwouo2005@gmail.com"
                        className="flex items-center space-x-3 hover:text-white transition-colors"
                      >
                        <Mail className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="break-all font-semibold">tchapwouo2005@gmail.com</span>
                      </a>
                    </li>
                    <li>
                      <a
                        href="mailto:dylanessomba2009@gmail.com"
                        className="flex items-center space-x-3 hover:text-white transition-colors"
                      >
                        <Mail className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="break-all">dylanessomba2009@gmail.com</span>
                      </a>
                    </li>
                    <li className="flex items-start space-x-3">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>Eyang Campus, La Lobo, La Lekié</span>
                    </li>
                  </ul>
                  <a
                    href={MAPS_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center space-x-2 px-4 sm:px-5 py-2 sm:py-2.5 border border-white/40 hover:border-amber-400 hover:text-amber-300 text-sky-200 text-xs sm:text-sm font-semibold rounded transition-colors"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Campus Map</span>
                  </a>
                </div>
              </Reveal>

              <Reveal delay={0.2}>
                <div className="space-y-3.5 sm:space-y-4">
                  <h4 className="text-white font-extrabold text-xs sm:text-sm tracking-widest uppercase">
                    {t("footer.quickLinks")}
                  </h4>
                  <ul className="space-y-2.5 sm:space-y-3 text-xs sm:text-sm">
                    {usefulLinks.map((l) => (
                      <li key={l.tab}>
                        <button
                          onClick={() => onNavigate(l.tab)}
                          className="text-slate-200 hover:text-amber-300 transition-colors font-medium"
                        >
                          {l.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>
          </div>
        </div>

        <div className="relative border-t border-white/15 pb-20 lg:pb-0">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 text-center text-xs text-slate-300">
            © 2026 {t("footer.copyright")}. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
};
