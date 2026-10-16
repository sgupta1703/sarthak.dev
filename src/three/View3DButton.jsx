import { useState } from 'react';
import { Magnetic, RollText } from '../site/components/Motion';
import { open3D, prefetch3D, supportsWebGL2 } from './launch';

function Cube() {
  return (
    <svg className="view3d-cube" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.6 13.6 4.8v6.4L8 14.4 2.4 11.2V4.8Z" />
      <path d="M2.4 4.8 8 8l5.6-3.2M8 8v6.4" />
    </svg>
  );
}

/* Hover, focus or touch start the download; the click opens the desk. */
export default function View3DButton({ variant = 'nav' }) {
  const [supported] = useState(supportsWebGL2);
  if (!supported) return null;
  const intent = { onPointerEnter: prefetch3D, onFocus: prefetch3D, onTouchStart: prefetch3D };
  if (variant === 'hero') {
    return (
      <Magnetic className="btn btn-ghost border-sweep view3d-hero" data-view3d="" {...intent} onClick={() => open3D()}>
        <Cube /><RollText>View in 3D</RollText>
      </Magnetic>
    );
  }
  return (
    <Magnetic className="nav-cta view3d-nav" data-view3d="" {...intent} onClick={() => open3D()} aria-label="View in 3D" title="View in 3D">
      <Cube /><span aria-hidden="true"><RollText>3D</RollText></span>
    </Magnetic>
  );
}
