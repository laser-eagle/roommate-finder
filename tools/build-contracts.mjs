import { execFileSync } from 'node:child_process';
import {
  existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, watch, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

const cwd = process.cwd();
const manifest = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
const isContract = name => /^@roommate-contracts\/[a-z][a-z0-9_-]*$/.test(name);

function build(directory) {
  const output = join(directory, 'dist');
  mkdirSync(output, { recursive: true });
  // Parallel consumer builds prepare independent files before publishing them.
  const stage = mkdtempSync(join(output, '.build-'));
  const bin = path => join(directory, 'node_modules', path);
  const run = (script, ...args) => execFileSync(process.execPath, [bin(script), ...args], {
    cwd: directory, stdio: 'inherit', windowsHide: true,
  });
  try {
    const plugin = {
      local: [process.execPath, bin('@bufbuild/protoc-gen-es/bin/protoc-gen-es')],
      out: stage,
      opt: ['target=js+dts', 'import_extension=js'],
    };
    run('@bufbuild/buf/bin/buf', 'generate', '../proto', '--template',
      JSON.stringify({ version: 'v2', plugins: [plugin] }));
    const modules = globSync('**/*_pb.js', { cwd: stage }).sort();
    if (!modules.length) throw new Error('No protobuf descriptors generated for ' + directory);
    if (existsSync(join(directory, 'src/helpers.ts'))) {
      run('typescript/bin/tsc', '--ignoreConfig', '--target', 'es2023', '--module', 'nodenext', '--strict',
        '--skipLibCheck', '--declaration', '--outDir', stage, 'src/helpers.ts');
      modules.push('helpers.js');
    }
    const index = modules.map(file => `export * from './${file.replaceAll('\\', '/')}';\n`).join('');
    const entries = ['index.d.ts', 'index.js'];
    for (const file of entries) writeFileSync(join(stage, file), index);
    const files = globSync('**/*.{js,ts}', { cwd: stage }).filter(file => !entries.includes(file));
    // Expose new exports only after their backing files are in place.
    for (const file of [...files, ...entries]) {
      const dest = join(output, file);
      const source = join(stage, file);
      if (existsSync(dest) && readFileSync(dest).equals(readFileSync(source))) continue;
      mkdirSync(dirname(dest), { recursive: true });
      renameSync(source, dest);
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (isContract(manifest.name)) build(cwd);
else for (const name of Object.keys(manifest.dependencies ?? {}).filter(isContract)) {
  const directory = realpathSync(join(cwd, 'node_modules', name));
  if (process.env.ROOMMATE_PM2_WATCH_CONTRACTS === '1') {
    // Local PM2 restarts this consumer and loads fresh descriptors after a schema edit.
    watch(join(directory, '../proto'), { recursive: true }, () => process.exit(0));
  }
  build(directory);
}

