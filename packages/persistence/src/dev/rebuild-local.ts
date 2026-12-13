const databaseServices = ['postgresql', 'mongodb', 'neo4j'];
const volumeOwners = {
  'postgresql-data': 'roommate-finder-dev-postgresql',
  'mongodb-data': 'roommate-finder-dev-mongodb',
  'mongodb-config': 'roommate-finder-dev-mongodb',
  'neo4j-data': 'roommate-finder-dev-neo4j',
  'neo4j-logs': 'roommate-finder-dev-neo4j',
};

type RunDocker = (args: string[], timeout?: number) => string;

export interface ComposeVolume {
  name: string;
  external?: boolean;
}

interface DockerVolume {
  Name: string;
  Driver: string;
  Labels: Record<string, string> | null;
  Options: Record<string, string> | null;
}

function lines(output: string): string[] {
  return output.trim().split(/\r?\n/).filter(Boolean);
}

export function rebuildLocalDatabases(
  docker: RunDocker,
  composeArgs: string[],
  project: string,
  volumes: Record<string, ComposeVolume>,
): void {
  const configured = Object.entries(volumeOwners).map(([key, legacyProject]) => {
    const volume = volumes[key];
    if (!volume || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]+$/.test(volume.name)) {
      throw new Error(`Expected a named volume for ${key}.`);
    }
    return { key, legacyProject, ...volume };
  });
  if (new Set(configured.map(volume => volume.name)).size !== configured.length) {
    throw new Error('The local databases must use separate volumes.');
  }

  const presentNames = new Set(lines(docker(['volume', 'ls', '--quiet'])));
  const existing = configured.filter(volume => presentNames.has(volume.name));
  const inspected = existing.length
    ? JSON.parse(docker(['volume', 'inspect', ...existing.map(volume => volume.name)])) as DockerVolume[]
    : [];
  const databaseContainers = new Set(lines(docker([
    ...composeArgs, 'ps', '--all', '--quiet', '--orphans=false', ...databaseServices,
  ])));

  for (const volume of existing) {
    const info = inspected.find(item => item.Name === volume.name);
    const owner = info?.Labels?.['com.docker.compose.project'];
    if (!info || info.Driver !== 'local' || Object.keys(info.Options ?? {}).length ||
        (owner !== project && owner !== volume.legacyProject) ||
        info.Labels?.['com.docker.compose.volume'] !== volume.key) {
      throw new Error(`Volume ${volume.name} does not belong to the local ${volume.key} database storage.`);
    }
    const users = lines(docker(['ps', '--all', '--quiet', '--no-trunc', '--filter', `volume=${volume.name}`]));
    if (users.some(id => !databaseContainers.has(id))) {
      throw new Error(`Volume ${volume.name} is attached to a container outside the local database services.`);
    }
  }

  docker([...composeArgs, 'rm', '--stop', '--force', 'adminer', 'mongo-express', ...databaseServices], 120_000);
  if (existing.length) docker(['volume', 'rm', ...existing.map(volume => volume.name)], 120_000);

  for (const volume of configured.filter(volume => volume.external)) {
    docker([
      'volume', 'create', '--label', `com.docker.compose.project=${project}`,
      '--label', `com.docker.compose.volume=${volume.key}`, volume.name,
    ]);
  }
}
