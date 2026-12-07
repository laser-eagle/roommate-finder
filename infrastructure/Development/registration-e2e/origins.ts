export const host = '127.0.0.1';
export const ports = {
  database: 55433,
  authorization: 3222,
  geoip: 3223,
  graph: 3221,
  neo4j: 37687,
  authentication: 3201,
  profiles: 3218,
  accounts: 3204,
  gateway: 3200,
  web: 5274,
  mailpit: 38025,
  smtp: 31025,
};

export function origin(service: keyof typeof ports): string {
  return `http://${host}:${ports[service]}`;
}
