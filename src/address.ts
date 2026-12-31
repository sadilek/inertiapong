/** They tell a browser the address under which the internet sees it. */
const STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];

/**
 * What all devices behind the same router have in common: the whole IPv4 address,
 * or the first half of the IPv6 address, because there every device has its own.
 */
export function networkOf(address: string): string | null {
  if (/^\d+(\.\d+){3}$/.test(address)) return address;
  if (!/^[\da-f:]+$/i.test(address) || !address.includes(':')) return null;
  const [head, tail] = address.toLowerCase().split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(':') : [];
    while (groups.length + rest.length < 8) groups.push('0');
    groups.push(...rest);
  }
  return groups.length === 8 ? groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':') : null;
}

/**
 * Asks for the public address. IPv4 is preferred, so that two phones do not end up
 * with different kinds. @returns null if nobody answers, e.g. offline
 */
export function findNetwork(patience = 4000): Promise<string | null> {
  return new Promise((resolve) => {
    const connection = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
    let ipv6: string | null = null;
    const finish = (network: string | null) => {
      clearTimeout(timer);
      connection.close();
      resolve(network);
    };
    const timer = setTimeout(() => finish(ipv6), patience);
    connection.onicecandidate = ({ candidate }) => {
      if (candidate?.type === 'srflx' && candidate.address) {
        const network = networkOf(candidate.address);
        if (network?.includes('.')) finish(network);
        else ipv6 ??= network;
      }
    };
    connection.onicegatheringstatechange = () => {
      if (connection.iceGatheringState === 'complete') finish(ipv6);
    };
    // Without anything to connect, the browser does not look for addresses.
    connection.createDataChannel('');
    connection.setLocalDescription().catch(() => finish(null));
  });
}
