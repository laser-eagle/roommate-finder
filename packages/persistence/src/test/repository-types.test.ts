import { existsSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import ts from 'typescript';
import { repository, services, loadService } from '../dev/workspace.js';

test('native repository declarations preserve model types and document/graph boundaries', async () => {
  const files = [join(repository, 'packages/persistence/src/test/repository-types.ts')];
  for (const service of await services()) {
    const file=join(repository,'services',service,'src/persistence/database.module.ts');
    if (existsSync(file)) files.push(file);
  }
  const program = ts.createProgram(files, {
    noEmit:true, strict:true, skipLibCheck:false, target:ts.ScriptTarget.ES2023,
    module:ts.ModuleKind.NodeNext, moduleResolution:ts.ModuleResolutionKind.NodeNext,
    experimentalDecorators:true, emitDecoratorMetadata:true, types:['node'], typeRoots:[join(repository, 'packages/persistence/node_modules/@types')],
  });
  const errors = ts.getPreEmitDiagnostics(program);
  assert.equal(errors.length, 0, ts.formatDiagnosticsWithColorAndContext(errors, {
    getCurrentDirectory:() => repository, getCanonicalFileName:name => name, getNewLine:() => '\n',
  }));
});
