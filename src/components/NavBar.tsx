import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { BUNDLE_SAVINGS } from '../data/blends';
import { formatEuro } from '../lib/math';
import { CoffeeCrestIcon } from './IntroOverlay';

export type NavSectionId = 'flavors' | 'inside' | 'shop' | 'range';

interface NavBarProps {
  entered: boolean;
  activeSection: NavSectionId;
  navTone: 'default' | 'light' | 'dark';
  cartCount: number;
  basketBumpKey: number;
  basketRef: React.RefObject<HTMLButtonElement | null>;
  onNavigate: (id: NavSectionId) => void;
  onOpenCart: () => void;
  onOpenStoreModal: () => void;
}

const NAV_ITEMS: Array<{ id: NavSectionId; label: string }> = [
  { id: 'flavors', label: 'Sorten' },
  { id: 'inside', label: 'Röstung' },
  { id: 'shop', label: 'Shop' },
  { id: 'range', label: '3er-Pack' },
];

export function NavBar({
  entered,
  activeSection,
  navTone,
  cartCount,
  basketBumpKey,
  basketRef,
  onNavigate,
  onOpenCart,
  onOpenStoreModal,
}: NavBarProps) {
  const pillRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumbStyle, setThumbStyle] = useState<{ left: number; width: number }>({
    left: 5,
    width: 72,
  });
  const [bumping, setBumping] = useState(false);

  const updateThumb = () => {
    const pill = pillRef.current;
    const btn = btnRefs.current[activeSection];
    if (!pill || !btn) return;
    setThumbStyle({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
    });
  };

  useLayoutEffect(() => {
    updateThumb();
  }, [activeSection, entered]);

  useEffect(() => {
    window.addEventListener('resize', updateThumb);
    return () => window.removeEventListener('resize', updateThumb);
  }, [activeSection]);

  useEffect(() => {
    if (basketBumpKey === 0) return;
    setBumping(true);
    const id = window.setTimeout(() => setBumping(false), 340);
    return () => window.clearTimeout(id);
  }, [basketBumpKey]);

  const toneClass = navTone === 'light' ? 'light' : navTone === 'dark' ? 'dark' : '';

  return (
    <nav
      className={`site-nav ${entered ? 'entered' : ''} ${toneClass}`}
      aria-label="Hauptnavigation"
    >
      <button
        type="button"
        className="nav-brand"
        onClick={() => onNavigate('flavors')}
        aria-label="Gusto Caffè Startseite"
      >
        <span className="nav-mark">
          <CoffeeCrestIcon size="62%" />
        </span>
        <span className="nav-wordmark">GUSTO CAFFÈ</span>
      </button>

      <div ref={pillRef} className="nav-pill" role="tablist" aria-label="Bereiche">
        <span
          className="nav-pill-thumb"
          style={{ left: thumbStyle.left, width: thumbStyle.width }}
          aria-hidden="true"
        />
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[item.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`nav-pill-btn ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="nav-actions">
        <button
          type="button"
          className="nav-chip nav-chip-promo"
          onClick={() => onNavigate('range')}
        >
          SPAR {formatEuro(BUNDLE_SAVINGS)}
        </button>

        <button
          ref={basketRef}
          type="button"
          className={`nav-chip nav-basket ${bumping ? 'bump' : ''}`}
          onClick={onOpenCart}
          aria-label={`Warenkorb öffnen (${cartCount} Artikel)`}
        >
          <ShoppingBag size={16} strokeWidth={2.1} />
          {cartCount > 0 && (
            <span key={cartCount} className="cart-badge" data-testid="cart-badge">
              {cartCount}
            </span>
          )}
        </button>

        <button type="button" className="nav-cta" onClick={onOpenStoreModal}>
          Vor-Ort-Service
        </button>
      </div>
    </nav>
  );
}
