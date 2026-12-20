import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { CanvasTexture, LinearFilter, MathUtils, SRGBColorSpace, Texture, Vector3 } from 'three';
import { QUALITY, SCREEN } from '../config';
import { detectTier } from '../launch';
import { computePose, morphPose } from './poses';
import { fx } from '../fx';
import { desk, useDesk } from '../store';
import { disposeWarm, programsLinked, warmPrograms } from './warm';

const ASSET_TIMEOUT = 25000;
const smooth = (a, b, x) => MathUtils.smoothstep(x, a, b);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// Starts slowly so the first frames still read as the page itself.
const easeDolly = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

function textureFrom(shot) {
  if (!shot?.image) return null;
  const tex = shot.image instanceof HTMLCanvasElement ? new CanvasTexture(shot.image) : new Texture(shot.image);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function luminance(image) {
  try {
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    return sum / 64;
  } catch {
    return 0.3;
  }
}

const p = new Vector3();
const t = new Vector3();

export default function Morph({ open, session }) {
  const { gl, scene, camera, size, setFrameloop } = useThree();
  const tweens = useRef([]);
  const epoch = useRef(0);
  const shot = useRef(null);
  const viewAspect = size.width / Math.max(1, size.height);

  useFrame(() => {
    const now = performance.now();
    tweens.current = tweens.current.filter((tw) => {
      const k = Math.min(1, (now - tw.start) / tw.duration);
      tw.update(k);
      if (k >= 1) { tw.done(); return false; }
      return true;
    });
  }, -2);

  useEffect(() => () => {
    const texture = shot.current?.texture;
    if (fx.snapshot === texture) fx.snapshot = null;
    texture?.dispose();
    shot.current = null;
    disposeWarm();
  }, []);

  useEffect(() => {
    const id = ++epoch.current;
    const alive = () => epoch.current === id;
    const root = desk.root;
    const pending = new Set();
    const frames = (n) => new Promise((resolve) => {
      let frame;
      const cancel = () => { cancelAnimationFrame(frame); pending.delete(cancel); resolve(); };
      const step = () => (--n <= 0 ? cancel() : (frame = requestAnimationFrame(step)));
      pending.add(cancel);
      frame = requestAnimationFrame(step);
    });
    const wait = (ms) => new Promise((resolve) => {
      const cancel = () => { clearTimeout(timer); pending.delete(cancel); resolve(); };
      const timer = setTimeout(cancel, ms);
      pending.add(cancel);
    });
    const tween = (duration, update) => new Promise((done) => {
      tweens.current.push({ id, start: performance.now(), duration, update, done });
    });
    const fade = async (to, ms) => {
      root.style.transition = `opacity ${ms}ms linear`;
      root.style.opacity = String(to);
      await wait(ms + 20);
      // On a busy main thread the transition starts late, so the clock alone
      // would swap the page out halfway through it.
      for (let i = 0; i < 40 && alive() && Number(getComputedStyle(root).opacity) !== to; i++) await wait(16);
    };
    // useProgress keeps every error since the page loaded; only this visit's count.
    const seenErrors = useProgress.getState().errors.length;
    const assets = async () => {
      const started = performance.now();
      while (alive()) {
        const { active, loaded, total, errors } = useProgress.getState();
        if (errors.length > seenErrors) throw new Error('A desk asset could not be loaded.');
        if (!active && loaded >= total && scene.userData.deskReady) return;
        if (performance.now() - started > ASSET_TIMEOUT) throw new Error('Desk assets timed out.');
        if (performance.now() - started > 150) useDesk.setState({ loading: true });
        await wait(60);
      }
    };
    // High/Mid always draw through the composer, including the exact page
    // snapshot. Effects fade via uniforms, so only one output needs compiling.
    // Low keeps its direct-to-canvas path. Retry if GPU detection changes tier.
    const warm = async () => {
      for (let pass = 0; pass < 3 && alive(); pass++) {
        const { quality } = useDesk.getState();
        const composer = (QUALITY[quality] || QUALITY.high).post !== 'none';
        await warmPrograms(gl, scene, camera, { composer, alive });
        await programsLinked(gl, { alive });
        if (useDesk.getState().quality === quality) return;
        await frames(2);
      }
    };
    const setShot = (s) => {
      const previous = shot.current?.texture;
      const texture = textureFrom(s);
      shot.current = s && { ...s, texture, w: window.innerWidth, h: window.innerHeight };
      fx.snapshot = texture;
      previous?.dispose();
      fx.screenLum = s?.image ? luminance(s.image) : 0.2;
    };
    const fit = () => {
      const s = shot.current;
      const pose = computePose('overview', camera.aspect);
      const m = morphPose(s ? s.width / s.height : camera.aspect, camera.aspect, pose.fov);
      fx.snapRect = m.rect;
      return m;
    };

    async function enter() {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const entry = session.entry;
      useDesk.setState({ phase: 'boot', entry, reducedMotion: reduced, focus: 'overview', panel: null, loading: false, bios: entry === 'direct', compiled: false });
      setFrameloop('always');
      // Out of the render loop until its shaders are linked (warm, below).
      scene.visible = false;
      root.style.visibility = 'visible';
      if (entry === 'direct') { root.style.transition = 'none'; root.style.opacity = '1'; desk.bridge.cover(); }
      else { root.style.transition = 'none'; root.style.opacity = '0'; }

      if (entry === 'morph') {
        setShot(session.snapshot);
        Object.assign(fx, { light: 0, screenMix: 0, flicker: 0, power: 1, post: 0 });
        useDesk.setState({ postOn: false });
        desk.place(fit());
      } else {
        Object.assign(fx, { light: 1, screenMix: 1, flicker: 0, power: 1, post: 1 });
        useDesk.setState({ postOn: true });
        desk.place(computePose(entry === 'direct' && session.focus ? session.focus : 'overview', camera.aspect));
        desk.terminal?.boot({ instant: entry !== 'direct' });
      }

      await assets();
      if (!alive()) return;
      // The tier decides shadows and effects, so compile only once it's known.
      if (useDesk.getState().qualityMode === 'auto') await Promise.race([detectTier(), wait(2500)]);
      if (!alive()) return;
      // The Suspense scene and the tier must be committed before compiling,
      // and the environment in place: it's part of every lit material's shader.
      await frames(2);
      if (!alive()) return;
      try {
        await desk.environment;
        if (!alive()) return;
        await warm();
      } catch { /* shaders compile on first draw instead */ }
      if (!alive()) return;
      scene.visible = true;
      useDesk.setState({ compiled: true });

      if (entry === 'direct') {
        useDesk.setState({ bios: false, loading: false });
        await wait(450);
        if (!alive()) return;
        useDesk.setState({ phase: 'ready', focus: 'overview' });
        desk.settle?.();
        if (session.focus) {
          await wait(250);
          if (alive()) (desk.activate ? desk.activate(session.focus) : desk.focus(session.focus));
        }
        return;
      }

      // The canvas shows exactly what the page shows; swap one for the other.
      await fade(1, entry === 'morph' ? 260 : 300);
      if (!alive()) return;
      desk.bridge.cover();
      useDesk.setState({ loading: false });

      if (entry === 'morph') {
        useDesk.setState({ phase: 'entering' });
        const from = camera.position.clone();
        const fromTarget = new Vector3(...SCREEN.center);
        const to = computePose('overview', camera.aspect);
        const ctrl = new Vector3().addVectors(from, to.position).multiplyScalar(0.5).add(new Vector3(-0.15, 0.12, 0.25));
        let booted = false;
        await tween(1850, (k) => {
          const e = easeDolly(k);
          const u = 1 - e;
          p.set(
            u * u * from.x + 2 * u * e * ctrl.x + e * e * to.position.x,
            u * u * from.y + 2 * u * e * ctrl.y + e * e * to.position.y,
            u * u * from.z + 2 * u * e * ctrl.z + e * e * to.position.z,
          );
          t.lerpVectors(fromTarget, to.target, easeInOut(Math.min(1, k * 1.15)));
          desk.controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, false);
          desk.controls.update(0);
          fx.light = smooth(0.06, 0.85, k);
          // The panel glitches, then wakes as a terminal; effects come on behind the flicker.
          fx.flicker = Math.max(0, 1 - Math.abs(k - 0.34) / 0.1);
          fx.screenMix = k > 0.36 ? 1 : 0;
          if (k > 0.36 && !booted) {
            booted = true;
            desk.terminal?.boot();
            useDesk.setState({ postOn: true });
          }
          fx.post = smooth(0.36, 0.8, k);
        });
        if (!alive()) return;
        fx.flicker = 0;
        fx.light = 1;
        fx.post = 1;
      }
      useDesk.setState({ phase: 'ready', focus: 'overview' });
      desk.settle?.();
    }

    async function exit() {
      const state = useDesk.getState();
      if (state.phase === 'hidden' || state.phase === 'parked') return;
      useDesk.setState({ phase: 'exiting', panel: null, inspect: false, card: null, paletteOpen: false, transit: false, hovered: null, loading: false, bios: false });
      desk.cancelPending?.();
      desk.cancelFlight?.();
      desk.closeDetail?.();
      desk.terminal?.blur();
      desk.onLeave?.();
      desk.controls.enabled = false;
      desk.controls.setFocalOffset(0, 0, 0, false);

      if (state.reducedMotion || state.phase !== 'ready') {
        desk.bridge.uncover();
        await fade(0, state.phase === 'ready' ? 300 : 160);
        if (!alive()) return;
        return park();
      }

      // A fresh capture only when the old one no longer matches the window.
      const s = shot.current;
      if (!s?.texture || s.fallback || s.w !== window.innerWidth || s.h !== window.innerHeight) {
        document.documentElement.classList.remove('is-3d');
        const fresh = await Promise.race([desk.bridge.snapshot().catch(() => null), wait(4500).then(() => null)]);
        if (!alive()) return;
        if (fresh) setShot(fresh);
      }
      const target = fit();
      const from = camera.position.clone();
      const fromTarget = desk.controls.getTarget(new Vector3());
      const ctrl = new Vector3().addVectors(from, target.position).multiplyScalar(0.5).add(new Vector3(0, 0.08, 0.18));
      const fromFov = camera.fov;
      let off = false;
      await tween(1300, (k) => {
        const e = easeInOut(k);
        const u = 1 - e;
        p.set(
          u * u * from.x + 2 * u * e * ctrl.x + e * e * target.position.x,
          u * u * from.y + 2 * u * e * ctrl.y + e * e * target.position.y,
          u * u * from.z + 2 * u * e * ctrl.z + e * e * target.position.z,
        );
        t.lerpVectors(fromTarget, target.target, easeInOut(Math.min(1, k * 1.2)));
        camera.fov = MathUtils.lerp(fromFov, target.fov, e);
        camera.updateProjectionMatrix();
        desk.controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, false);
        desk.controls.update(0);
        fx.light = 1 - smooth(0.15, 0.95, k);
        fx.flicker = Math.max(0, 1 - Math.abs(k - 0.56) / 0.09);
        fx.screenMix = k > 0.58 ? 0 : 1;
        fx.post = 1 - smooth(0.4, 0.6, k);
        if (k > 0.62 && !off) { off = true; useDesk.setState({ postOn: false }); }
      });
      if (!alive()) return;
      fx.flicker = 0;
      await frames(2);
      if (!alive()) return;
      desk.bridge.uncover();
      await fade(0, 260);
      if (!alive()) return;
      park();
    }

    function park() {
      useDesk.setState({ phase: 'parked', focus: 'overview' });
      root.style.visibility = 'hidden';
      setFrameloop('never');
      desk.bridge.exited();
    }

    (open ? enter() : exit()).catch((error) => {
      if (alive()) desk.bridge.failed?.(error);
    });
    return () => {
      ++epoch.current;
      pending.forEach((cancel) => cancel());
      tweens.current = tweens.current.filter((tw) => {
        if (tw.id !== id) return true;
        tw.done();
        return false;
      });
    };
    // Re-run only when the session or open state changes.
  }, [open, session.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the page filling the viewport if the window resizes mid-morph.
  useEffect(() => {
    const phase = useDesk.getState().phase;
    if (phase === 'boot' && session.entry === 'morph' && shot.current) {
      const s = shot.current;
      const pose = computePose('overview', viewAspect);
      const m = morphPose(s.width / s.height, viewAspect, pose.fov);
      fx.snapRect = m.rect;
      desk.place(m);
    }
  }, [viewAspect, session.entry]);

  return null;
}
