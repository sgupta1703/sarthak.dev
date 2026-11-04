/* Side-effect helpers shared by the page and the 3D desk. */

export function toast(message) {
  window.dispatchEvent(new CustomEvent('site:toast', { detail: { message, id: `${Date.now()}-${Math.random()}` } }));
}
