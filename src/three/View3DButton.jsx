import { useState } from 'react';
import { open3D, prefetch3D, supportsWebGL2 } from './launch';

function Cube() {
  return (
    <svg className="view3d-cube" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.6 13.6 4.8v6.4L8 14.4 2.4 11.2V4.8Z" />
      <path d="M2.4 4.8 8 8l5.6-3.2M8 8v6.4" />
    </svg>
  );
}

/* A plain button: hover, focus or touch start the download, the click opens
   the desk. Renders nothing without WebGL2. */
export default function View3DButton({ className = 'view3d', children = 'View in 3D' }) {
  const [supported] = useState(supportsWebGL2);
  if (!supported) return null;
  return (
    <button
      type="button"
      className={className}
      data-view3d=""
      onPointerEnter={prefetch3D}
      onFocus={prefetch3D}
      onTouchStart={prefetch3D}
      onClick={() => open3D()}
    >
      <Cube />
      <span>{children}</span>
    </button>
  );
}
