import { useState } from 'react';
import { Clock, ExternalLink, Mail, MapPin, Phone, Star, X } from 'lucide-react';
import {
  BUNDLE_SAVINGS,
  STORE_INFO,
  STORE_VIDEO_POSTER,
  STORE_VIDEO_URL,
} from '../data/blends';
import { formatEuro } from '../lib/math';

interface StoreModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToBundle: () => void;
  onOpenCatalog: () => void;
}

export function StoreModal({
  open,
  onClose,
  onJumpToBundle,
  onOpenCatalog,
}: StoreModalProps) {
  const [videoErrored, setVideoErrored] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Gusto Caffè Store & Impressum"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-[#f8f2ea] p-6 text-[#1d1a22] shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
        data-testid="store-modal"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mono text-xs uppercase tracking-[0.16em] text-black/60">
              {STORE_INFO.brand} · {STORE_INFO.owner}
            </p>
            <h2 className="disp mt-1 text-3xl sm:text-4xl">Unser Store in Tamm</h2>
            <p className="mt-2 text-sm text-black/75">{STORE_INFO.tagline}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-black/15 hover:bg-black/5"
            aria-label="Store-Informationen schließen"
          >
            <X size={18} />
          </button>
        </div>

        {!videoErrored && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-black/10 bg-[#1d1a22]">
            <video
              src={STORE_VIDEO_URL}
              poster={STORE_VIDEO_POSTER}
              controls
              muted
              playsInline
              preload="metadata"
              onError={() => setVideoErrored(true)}
              className="aspect-video max-h-60 w-full object-cover"
            />
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-black/10 bg-white/75 p-5">
            <div className="flex items-center gap-2 font-semibold">
              <MapPin size={17} />
              <span>{STORE_INFO.address}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-black/70">
              Erleben Sie italienischen Kaffeegenuss direkt vor Ort in Tamm bei Ludwigsburg –
              persönliche Beratung zu Caffè Borbone, Toraldo &amp; ESE-Maschinen inklusive.
            </p>
            <div className="mt-3 space-y-1 border-t border-black/8 pt-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-black/80">
                <Clock size={13} />
                <span>Öffnungszeiten</span>
              </div>
              {STORE_INFO.hours.map((h) => (
                <div key={h.day} className="flex justify-between text-black/70">
                  <span>{h.day}</span>
                  <span className="mono">{h.time}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-black/10 bg-white/75 p-5">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Phone size={17} />
                <span>Kontakt &amp; Vor-Ort-Service</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-black/70">
                {STORE_INFO.serviceArea}. Schnellbelieferung für Gastronomie &amp; Büros sowie
                Maschinen-Wartung.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`tel:${STORE_INFO.landline.replace(/\s+/g, '')}`}
                  className="mono inline-flex items-center gap-1.5 rounded-full bg-[#f4d793] px-3.5 py-1.5 text-xs font-medium text-[#1d1a22]"
                >
                  <Phone size={12} />
                  {STORE_INFO.landline}
                </a>
                <a
                  href={`tel:${STORE_INFO.phone.replace(/\s+/g, '')}`}
                  className="mono inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1d1a22]"
                >
                  <Phone size={12} />
                  {STORE_INFO.phone}
                </a>
                <a
                  href={`mailto:${STORE_INFO.email}`}
                  className="mono inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1d1a22]"
                >
                  <Mail size={12} />
                  {STORE_INFO.email}
                </a>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/8 pt-3 text-[11px] text-black/65">
              <span className="mono">USt-IdNr.: {STORE_INFO.vatId}</span>
              <div className="flex items-center gap-3">
                <a
                  href={STORE_INFO.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline decoration-black/25 underline-offset-4 hover:text-black"
                >
                  Instagram <ExternalLink size={11} />
                </a>
                <a
                  href={STORE_INFO.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline decoration-black/25 underline-offset-4 hover:text-black"
                >
                  Facebook <ExternalLink size={11} />
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="mono text-xs uppercase tracking-[0.14em] text-black/60">
              Das sagen unsere Kunden
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4d793]/75 px-3 py-1 text-xs font-semibold">
              <Star size={12} fill="#eab308" className="text-[#eab308]" />
              {STORE_INFO.rating.score} / 5 ({STORE_INFO.rating.count} Google-Bewertungen)
            </span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {STORE_INFO.testimonials.map((t) => (
              <div
                key={t.name}
                className="flex flex-col justify-between rounded-2xl border border-black/10 bg-white/75 p-4"
              >
                <div>
                  <div className="mb-2 flex gap-0.5 text-[#eab308]" aria-label="5 von 5 Sternen">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} size={13} fill="currentColor" />
                    ))}
                  </div>
                  <p className="text-xs leading-relaxed text-black/80">„{t.quote}“</p>
                </div>
                <div className="mt-3 flex items-center gap-2.5 border-t border-black/5 pt-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1d1a22] text-xs font-bold text-[#f8f2ea]">
                    {t.initial}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{t.name}</p>
                    <p className="truncate text-[11px] text-black/60">{t.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
          <p className="text-xs text-black/65">
            {STORE_INFO.shippingSummary} · 3er-Pack Vorteil: {formatEuro(BUNDLE_SAVINGS)} sparen.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCatalog();
              }}
              className="rounded-full border border-black/20 bg-white px-4 py-2 text-xs font-semibold text-[#1d1a22] hover:bg-black/5"
            >
              Gesamtsortiment
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpToBundle();
              }}
              className="rounded-full bg-[#1d1a22] px-5 py-2 text-xs font-semibold text-[#f8f2ea]"
            >
              Zum 3er-Pack Konfigurator
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
