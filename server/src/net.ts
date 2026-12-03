import { isIPv6 } from 'node:net';

/**
 * The rate-limit bucket for a client address. IPv4 addresses are used as they are. IPv6 clients
 * usually control a whole /64, so they share one bucket per /64; otherwise rotating addresses
 * inside it would give unlimited attempts.
 */
export function ipBucket(address: string) {
  const ip = address.trim().replace(/^\[|\]$/g, '').split('%')[0];
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!isIPv6(ip)) return ip || 'unknown';
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  // An embedded IPv4 tail (a.b.c.d) only affects the last 32 bits, which a /64 ignores.
  const fill = ip.includes('::') ? Array(Math.max(0, 8 - left.length - right.length)).fill('0') : [];
  const groups = [...left, ...fill, ...right].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, ''));
  return `${groups.join(':')}::/64`;
}
