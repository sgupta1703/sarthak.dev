// The few downloaded models. Scene preloads them; the desk forgets them when
// it's disposed, so a failed download is fetched again on the next visit.
export const MODELS = ['duck', 'plant', 'succulent', 'stationery'].map((name) => `/3d/models/${name}.glb`);
