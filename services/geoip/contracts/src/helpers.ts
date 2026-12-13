/// <reference types="node" />
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

/** Canonical public address accepted by GeoIP, including IPv4-mapped IPv6 peers. */
export function publicGeoIpAddress(address: string | undefined): string | null {
  if (!address || !isIP(address) || address.includes('%')) return null;
  const ip = ipaddr.process(address);
  return ip.range() === 'unicast' ? ip.toString() : null;
}
