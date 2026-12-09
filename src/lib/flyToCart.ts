export interface FlyPackRequest {
  sourceEl: HTMLElement;
  imageUrl: string;
  delayMs?: number;
}

/**
 * Animates copies of pouch images from their source DOM rect into the nav basket chip
 * along a 3-keyframe parabolic arc, matching the specification.
 */
export function flyPacksToCart(
  requests: FlyPackRequest[],
  basketEl: HTMLElement | null,
  reducedMotion: boolean,
  onLandEach: () => void,
  onAllLanded: () => void
) {
  if (reducedMotion || !basketEl || requests.length === 0) {
    requests.forEach(() => onLandEach());
    onAllLanded();
    return;
  }

  const basketRect = basketEl.getBoundingClientRect();
  const bx = basketRect.left + basketRect.width / 2;
  const by = basketRect.top + basketRect.height / 2;

  let completed = 0;

  requests.forEach((req, idx) => {
    const srcRect = req.sourceEl.getBoundingClientRect();
    const sx = srcRect.left + srcRect.width / 2;
    const sy = srcRect.top + srcRect.height / 2;
    const dx = bx - sx;
    const dy = by - sy;
    const endScale = Math.min(0.2, 30 / Math.max(40, srcRect.height));
    const midLift = Math.min(160, 0.35 * Math.abs(dy) + 60);

    const clone = document.createElement('img');
    clone.src = req.imageUrl;
    clone.alt = '';
    clone.style.position = 'fixed';
    clone.style.left = `${srcRect.left}px`;
    clone.style.top = `${srcRect.top}px`;
    clone.style.width = `${srcRect.width}px`;
    clone.style.height = `${srcRect.height}px`;
    clone.style.objectFit = 'contain';
    clone.style.zIndex = '70';
    clone.style.pointerEvents = 'none';
    clone.style.filter = 'drop-shadow(0 10px 14px rgba(0, 0, 0, 0.25))';
    clone.style.transformOrigin = 'center center';
    document.body.appendChild(clone);

    const delay = req.delayMs ?? idx * 120;
    const anim = clone.animate(
      [
        {
          transform: 'translate(0px, 0px) scale(1) rotate(0deg)',
          opacity: 1,
        },
        {
          offset: 0.45,
          transform: `translate(${dx * 0.4}px, ${dy * 0.4 - midLift}px) scale(${
            0.45 + endScale
          }) rotate(-10deg)`,
          opacity: 1,
        },
        {
          transform: `translate(${dx}px, ${dy}px) scale(${endScale}) rotate(-18deg)`,
          opacity: 0.15,
        },
      ],
      {
        duration: 900,
        delay,
        easing: 'cubic-bezier(0.5, 0, 0.2, 1)',
        fill: 'forwards',
      }
    );

    anim.onfinish = () => {
      clone.remove();
      onLandEach();
      completed += 1;
      if (completed === requests.length) {
        onAllLanded();
      }
    };
  });
}
