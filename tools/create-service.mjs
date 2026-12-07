import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const services = fileURLToPath(new URL('../services/', import.meta.url));

export async function createService(name, parent = services) {
  if (typeof name !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(name)) {
    throw new Error('Use a lowercase service name containing letters, numbers, hyphens, or underscores.');
  }
  const reference = JSON.parse(await readFile(join(services, 'accounts/package.json'), 'utf8'));
  const versions = (names, group) => Object.fromEntries(names.map(pkg => [pkg, reference[group][pkg]]));
  const contractTemplate = JSON.parse(await readFile(join(services, 'profiles/contracts/package.json'), 'utf8'));
  const contractName = `@roommate-contracts/${name}`;
  const builder = 'node ../../tools/build-contracts.mjs';
  const manifest = {
    name, version: '0.0.1', private: true, type: 'module',
    scripts: {
      build: `${builder} && nest build`,
      'start:dev': 'node --watch-path=proto --import ../../tools/build-contracts.mjs node_modules/@nestjs/cli/bin/nest.js start --watch',
      start: 'node --env-file-if-exists=.env dist/main.js',
    },
    dependencies: { [contractName]: 'workspace:*', ...versions(['@nestjs/common', '@nestjs/core', '@nestjs/platform-express',
      '@roommate/service-runtime', 'reflect-metadata', 'rxjs'], 'dependencies') },
    devDependencies: versions(['@nestjs/cli', '@types/node', 'typescript'], 'devDependencies'),
  };
  const dir = join(parent, name);
  await mkdir(dir); // Existing service directories must never be overwritten.
  try {
    await writeService(dir, name, manifest, { ...contractTemplate, name: contractName });
    // The modules list is the final section. One append preserves concurrent additions.
    await appendFile(join(parent, '../buf.yaml'), `  - path: services/${name}/proto\n`);
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

async function writeService(dir, name, manifest, contracts) {
  const protoDir = join(dir, 'proto/roommate/v1');
  await mkdir(protoDir, { recursive: true });
  await mkdir(join(dir, 'contracts'));
  await writeFile(join(dir, 'contracts/package.json'), JSON.stringify(contracts, null, 2) + '\n');
  await writeFile(join(protoDir, name.replaceAll('-', '_') + '.proto'), 'syntax = "proto3";\npackage roommate.v1;\n');
  await mkdir(join(dir, 'src'));
  await writeFile(join(dir, '.env.example'), 'AUTHORIZATION_URL=http://127.0.0.1:3122\n');
  await writeFile(join(dir, 'nest-cli.json'), JSON.stringify({
    sourceRoot: 'src',
    compilerOptions: { deleteOutDir: true },
  }, null, 2) + '\n');
  await writeFile(join(dir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
  await writeFile(join(dir, 'tsconfig.json'), JSON.stringify({
    extends: '../../tsconfig.base.json',
    compilerOptions: { rootDir: 'src', outDir: 'dist', types: ['node'] },
    include: ['src/**/*.ts'],
  }, null, 2) + '\n');
  await writeFile(join(dir, 'src/main.ts'), `import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 0), process.env.HOST ?? 'localhost');
Logger.log(\`${name} listening at \${await app.getUrl()}\`, 'Bootstrap');
`);
  await writeFile(join(dir, 'src/app.module.ts'), `import { Controller, Get, Module } from '@nestjs/common';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
@Controller()
class HealthController {
  @Get()
  @RequireAccess('ServiceInfo', 'read')
  health() { return { status: 'ok' }; }
}

@Module({
  imports: [ActorAuthModule.forAudience('roommate:${name}')],
  controllers: [HealthController],
})
export class AppModule {}
`);
}

if (import.meta.main) {
  try {
    await createService(process.argv[2]);
    console.log(`Created services/${process.argv[2]}. Run pnpm install to link its workspace dependencies.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

