/**
 * Tiny terminal logger with color + verdict markers.
 * No deps. Compatible with Windows terminals (no fancy unicode unless TTY).
 */

const isTTY = process.stdout.isTTY;
const supportsColor = isTTY && process.env.TERM !== 'dumb';

function paint(code, text) {
  return supportsColor ? `\x1b[${code}m${text}\x1b[0m` : text;
}

const c = {
  dim: t => paint('2', t),
  bold: t => paint('1', t),
  red: t => paint('31', t),
  green: t => paint('32', t),
  yellow: t => paint('33', t),
  blue: t => paint('34', t),
  magenta: t => paint('35', t),
  cyan: t => paint('36', t),
  gray: t => paint('90', t),
};

export const log = {
  info: (msg) => console.log(`${c.cyan('•')} ${msg}`),
  ok: (msg) => console.log(`${c.green('✓')} ${msg}`),
  warn: (msg) => console.log(`${c.yellow('!')} ${msg}`),
  err: (msg) => console.error(`${c.red('✗')} ${msg}`),
  step: (msg) => console.log(`${c.bold(c.blue('→'))} ${c.bold(msg)}`),
  dim: (msg) => console.log(c.gray(msg)),
  header: (msg) => {
    const bar = '─'.repeat(Math.min(60, msg.length + 4));
    console.log('');
    console.log(c.dim(bar));
    console.log(`  ${c.bold(msg)}`);
    console.log(c.dim(bar));
  },
};

export const verdict = {
  GREEN: c.green('GREEN'),
  YELLOW: c.yellow('YELLOW'),
  RED: c.red('RED'),
  GRAY: c.gray('SKIP'),
};

export function statusBadge(level) {
  switch (level) {
    case 'green': case 'ok': case 'pass': return verdict.GREEN;
    case 'yellow': case 'warn': return verdict.YELLOW;
    case 'red': case 'fail': return verdict.RED;
    default: return verdict.GRAY;
  }
}

export { c as colors };
