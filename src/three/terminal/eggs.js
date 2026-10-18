import { PALETTE } from './surface';
import { fx } from '../fx';
import { desk, useDesk } from '../store';

/* Hidden commands. They don't appear in `help`. */

function glitch(ms = 1400) {
  const start = performance.now();
  const tick = () => {
    const k = (performance.now() - start) / ms;
    fx.flicker = k < 1 ? 0.6 + 0.4 * Math.sin(k * 40) : 0;
    if (k < 1) requestAnimationFrame(tick);
  };
  tick();
}

/* A fake vim that only lets you out with :q (or :q!, :wq, :x). */
function vim(shell, file) {
  const state = { cmd: '', attempts: 0, escapes: 0, message: '' };
  shell.mode = {
    name: 'vim',
    input(value) { state.cmd = value; shell.dirty = true; },
    escape() {
      state.escapes += 1;
      state.message = state.escapes > 1 ? 'Type  :q  and press Enter to exit Vim' : '';
      shell.dirty = true;
    },
    submit(value) {
      const v = value.trim();
      if (/^:(q!?|wq!?|x|qa!?)$/.test(v)) {
        shell.mode = null;
        shell.overlay = null;
        shell.print([[{ t: 'You escaped vim. Most people don’t.', c: 'green' }]]);
        desk.achieve?.('vim');
        return;
      }
      state.attempts += 1;
      state.message = v.startsWith(':') ? `E492: Not an editor command: ${v.slice(1)}` : state.attempts > 1 ? 'Type  :q  and press Enter to exit Vim' : '-- INSERT --';
      state.cmd = '';
      shell.dirty = true;
    },
  };
  shell.overlay = (ctx, surface) => {
    const { canvas } = surface;
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `400 ${surface.fontSize}px "Geist Mono", monospace`;
    ctx.textBaseline = 'top';
    const rows = surface.rows;
    for (let r = 1; r < rows - 1; r++) {
      ctx.fillStyle = '#3a6ea5';
      ctx.fillText('~', surface.padX, surface.padY + r * surface.lineHeight);
    }
    ctx.fillStyle = PALETTE.fg;
    ctx.fillText(file ? `"${file}" [readonly]` : '', surface.padX, surface.padY);
    const y = surface.padY + (rows - 1) * surface.lineHeight;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y - 6, canvas.width, surface.lineHeight + 8);
    ctx.fillStyle = state.message.startsWith('E') ? PALETTE.red : PALETTE.white;
    ctx.fillText(state.cmd || state.message || (file ? '' : 'VIM - Vi IMproved · type :q to quit'), surface.padX, y);
  };
  shell.dirty = true;
}

export function installEggs(commands, shell, act) {
  const p = (x, c) => shell.print(x, c);
  commands.hidden.sudo = {
    match: (raw) => /^sudo\s+rm\s+-(rf|fr)\s+\/\s*$/i.test(raw) || /^sudo\s+rm\s+-(rf|fr)\s+\/\*\s*$/i.test(raw),
    run(args, raw) {
      if (!/rm\s+-(rf|fr)/i.test(raw)) return p('sarthak is not in the sudoers file. This incident will be reported.', 'red');
      glitch();
      desk.sfx?.glitch();
      shell.later(() => {
        p([[{ t: 'rm: it is dangerous to operate recursively on ', c: 'red' }, { t: '/', c: 'white' }], [{ t: 'nice try.', c: 'yellow', b: true }]]);
        desk.achieve?.('sudo');
      }, 1450);
    },
  };
  commands.hidden.rm = { run: () => p('rm: permission denied. (this desk is read-only)', 'red') };
  commands.hidden.vim = { run: (args) => vim(shell, args[0]) };
  commands.hidden.vi = commands.hidden.vim;
  commands.hidden.nvim = commands.hidden.vim;
  commands.hidden.ping = {
    run(args) {
      const host = (args[0] || '').toLowerCase();
      if (!/^(subjugator|sub|sub9|subjugator9)$/.test(host)) {
        return p(host ? `ping: ${host}: try \`ping subjugator\`` : 'usage: ping <host>', 'dim');
      }
      act.focus('shelf');
      shell.later(() => {
        useDesk.setState({ subSpin: true });
        desk.sfx?.sonar();
      }, 1300);
      // Not cancellable: whatever stops the ping, the sub must stop spinning.
      setTimeout(() => useDesk.setState({ subSpin: false }), 5600);
      p([[{ t: 'PING subjugator (10.0.0.9): 56 data bytes', c: 'fg' }]]);
      [0, 1, 2, 3].forEach((i) => shell.later(() => {
        p([[{ t: `64 bytes from subjugator: icmp_seq=${i} ttl=64 time=${(12 + Math.random() * 9).toFixed(1)} ms`, c: 'cyan' }]]);
        if (i === 3) { p('--- thrusters responding ---', 'green'); desk.achieve?.('ping'); }
      }, 1400 + i * 900));
    },
  };
}
