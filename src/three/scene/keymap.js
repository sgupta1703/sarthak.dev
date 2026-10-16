/* Keyboard layout and the character → key map the terminal uses to press keys. */
/* 75% ANSI layout: [label, width in u, KeyboardEvent.code]. A null label is a gap. */
export const ROWS = [
  [['esc', 1, 'Escape'], [null, 0.25], ['F1', 1, 'F1'], ['F2', 1, 'F2'], ['F3', 1, 'F3'], ['F4', 1, 'F4'], [null, 0.25], ['F5', 1, 'F5'], ['F6', 1, 'F6'], ['F7', 1, 'F7'], ['F8', 1, 'F8'], [null, 0.25], ['F9', 1, 'F9'], ['F10', 1, 'F10'], ['F11', 1, 'F11'], ['F12', 1, 'F12'], [null, 0.25], ['del', 1, 'Delete']],
  [['`', 1, 'Backquote'], ...'1234567890'.split('').map((d) => [d, 1, `Digit${d}`]), ['-', 1, 'Minus'], ['=', 1, 'Equal'], ['⌫', 2, 'Backspace'], ['home', 1, 'Home']],
  [['tab', 1.5, 'Tab'], ...'QWERTYUIOP'.split('').map((k) => [k, 1, `Key${k}`]), ['[', 1, 'BracketLeft'], [']', 1, 'BracketRight'], ['\\', 1.5, 'Backslash'], ['pgup', 1, 'PageUp']],
  [['caps', 1.75, 'CapsLock'], ...'ASDFGHJKL'.split('').map((k) => [k, 1, `Key${k}`]), [';', 1, 'Semicolon'], ["'", 1, 'Quote'], ['enter', 2.25, 'Enter'], ['pgdn', 1, 'PageDown']],
  [['shift', 2.25, 'ShiftLeft'], ...'ZXCVBNM'.split('').map((k) => [k, 1, `Key${k}`]), [',', 1, 'Comma'], ['.', 1, 'Period'], ['/', 1, 'Slash'], ['shift', 1.75, 'ShiftRight'], ['↑', 1, 'ArrowUp'], ['end', 1, 'End']],
  [['ctrl', 1.25, 'ControlLeft'], ['❖', 1.25, 'MetaLeft'], ['alt', 1.25, 'AltLeft'], ['', 6.25, 'Space'], ['alt', 1, 'AltRight'], ['fn', 1, 'Fn'], ['ctrl', 1, 'ControlRight'], ['←', 1, 'ArrowLeft'], ['↓', 1, 'ArrowDown'], ['→', 1, 'ArrowRight']],
];

const CHAR_CODES = {
  ' ': 'Space', '`': 'Backquote', '~': 'Backquote', '-': 'Minus', _: 'Minus', '=': 'Equal', '+': 'Equal', '[': 'BracketLeft', '{': 'BracketLeft',
  ']': 'BracketRight', '}': 'BracketRight', '\\': 'Backslash', '|': 'Backslash', ';': 'Semicolon', ':': 'Semicolon', "'": 'Quote', '"': 'Quote',
  ',': 'Comma', '<': 'Comma', '.': 'Period', '>': 'Period', '/': 'Slash', '?': 'Slash', '\n': 'Enter',
  '!': 'Digit1', '@': 'Digit2', '#': 'Digit3', $: 'Digit4', '%': 'Digit5', '^': 'Digit6', '&': 'Digit7', '*': 'Digit8', '(': 'Digit9', ')': 'Digit0',
};
export const codeForChar = (ch) => (/[a-z]/i.test(ch) ? `Key${ch.toUpperCase()}` : /\d/.test(ch) ? `Digit${ch}` : CHAR_CODES[ch]);

