import { useProgress } from '@react-three/drei';
import { useDesk } from '../store';

/* BIOS-style progress. Full screen for deep links; for the morph it's a thin
   strip over the frozen page, shown only if assets are still on their way. */
export default function Loader() {
  const bios = useDesk((s) => s.bios);
  const loading = useDesk((s) => s.loading);
  const { progress, item, loaded, total } = useProgress();
  const pct = Math.round(total ? progress : 100);
  const name = item ? item.split('/').pop() : 'scene';
  if (bios) {
    return (
      <div className="desk-bios" role="status" aria-live="polite">
        <p>SG-BIOS v2.0 · Gainesville, FL</p>
        <p>Checking memory… OK</p>
        <p>Loading the desk… {pct}%</p>
        <p className="desk-bios-item">{loaded}/{total || 1} {name}</p>
        <div className="desk-bios-bar"><span style={{ width: `${pct}%` }} /></div>
      </div>
    );
  }
  if (!loading) return null;
  return (
    <div className="desk-strip" role="status" aria-live="polite">
      <span>POST</span> loading {name} · {pct}%
      <div className="desk-bios-bar"><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
