import { Code, ConnectError } from '@connectrpc/connect';
import { beforeEach, expect, it, vi } from 'vitest';
import { open } from 'maxmind';
import { GeoIpService } from '../src/geoip.service.js';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('maxmind', () => ({ open: vi.fn(async () => ({ get })) }));

async function service() {
  const geoip = new GeoIpService();
  await geoip.onModuleInit();
  return geoip;
}

beforeEach(() => {
  get.mockReset().mockReturnValue({
    country: { iso_code: 'US' },
    subdivisions: [{ names: { en: 'California' } }],
    city: { names: { en: 'Mountain View' } },
    location: { latitude: 37, longitude: -122 },
  });
});

it('returns the three location fields and normalizes mapped IPv4 addresses', async () => {
  const geoip = await service();
  expect(geoip.locate('::ffff:8.8.8.8')).toEqual({
    countryCode: 'US', region: 'California', city: 'Mountain View',
  });
  expect(get).toHaveBeenCalledWith('8.8.8.8');
});

it('skips private, reserved and malformed addresses', async () => {
  const geoip = await service();
  for (const address of ['::1', '::ffff:10.0.0.1', '100.64.0.1', '224.0.0.1', '192.0.2.1',
    '2001:db8::1', 'fd00::1', 'fe80::1%12', 'invalid', '']) {
    expect(geoip.locate(address)).toBeUndefined();
  }
  expect(get).not.toHaveBeenCalled();
});

it('preserves partial IPv6 matches and reports unmapped addresses as unknown', async () => {
  const geoip = await service();
  get.mockReturnValueOnce({ country: { iso_code: 'CA' } }).mockReturnValueOnce(null)
    .mockReturnValueOnce({ country: { iso_code: 'ZZ' } });
  const address = '2001:4860:4860::8888';
  expect(geoip.locate(address)).toEqual({ countryCode: 'CA', region: undefined, city: undefined });
  expect(get).toHaveBeenCalledWith(address);
  expect(geoip.locate(address)).toBeUndefined();
  expect(geoip.locate(address)).toBeUndefined();
});

it('distinguishes a database failure from an unknown location', async () => {
  const error = new ConnectError('GeoIP database unavailable.', Code.Unavailable);
  vi.mocked(open).mockRejectedValueOnce(new Error('missing database'));
  const unavailable = await service();
  expect(unavailable.locate('::1')).toBeUndefined();
  expect(() => unavailable.locate('8.8.8.8')).toThrow(error);

  const geoip = await service();
  get.mockImplementationOnce(() => { throw new Error('damaged record'); });
  expect(() => geoip.locate('8.8.8.8')).toThrow(error);
});
