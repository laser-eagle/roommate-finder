import { glob, mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parse } from 'yaml'
import { z } from 'zod'
import { decisionSchema } from '../src/decision-schema.ts'

const root = new URL('../', import.meta.url)
const paths = {}
const reference = []

function documentDeclaration(node, owner = '') {
  const doc = node.jsDoc?.at(-1)
  const name = ts.isVariableStatement(node) ? node.declarationList.declarations[0].name : node.name
  if (doc && name) {
    const title = owner + name.getText()
    reference.push('### `' + title + '`', '', ts.getTextOfJSDocComment(doc.comment), '')
    for (const tag of doc.tags ?? []) {
      const description = ts.getTextOfJSDocComment(tag.comment)?.replaceAll('\r\n', '\n')
      if (tag.tagName.text === 'openapi') {
        Object.assign(paths, parse(description))
      } else if (ts.isJSDocParameterTag(tag)) {
        reference.push('- `' + tag.name.getText() + '` ' + description.replace(/^-\s*/, ''))
      } else {
        const label = tag.tagName.text[0].toUpperCase() + tag.tagName.text.slice(1)
        reference.push('- **' + label + '** ' + description)
      }
    }
    if (reference.at(-1)) reference.push('')
  }
  if (ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) {
    for (const member of node.members) documentDeclaration(member, name.getText() + '.')
  }
}

const files = await Array.fromAsync(glob('src/**/*.ts', { cwd: fileURLToPath(root) }))
for (const file of files.sort()) {
  const source = await readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8')
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  for (const node of tree.statements) {
    if (node.modifiers?.some(token => token.kind === ts.SyntaxKind.ExportKeyword)) documentDeclaration(node)
  }
}

if (!Object.keys(paths).length) throw new Error('Missing @openapi documentation for the decision endpoint.')
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
const delegation = 'Send a bearer JWT that the original recipient signs for Authorization. The delegation includes the signed original request.'
const exampleSetup = 'For the cURL example, set AUTHORIZATION_URL to the Authorization service origin and DELEGATION_JWT to the signed delegation for the original request.'
const contract = {
  openapi: '3.1.0',
  info: { title: 'Authorization', version, description: exampleSetup },
  paths,
  components: {
    securitySchemes: { signedDelegation: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: delegation } },
    schemas: { DecisionRequest: z.toJSONSchema(decisionSchema, { io: 'input' }) },
  },
}

const page = [
  '# Authorization API reference', '',
  '<!-- Generated from the service JSDoc and request schema. Run pnpm --filter authorization docs:generate to update. -->', '',
  '[OpenAPI contract](authorization.openapi.json) · [Decision flowchart](flowcharts/authorization-process.mmd)', '',
]
for (const [path, methods] of Object.entries(paths)) {
  for (const [method, operation] of Object.entries(methods)) {
    page.push('## `' + method.toUpperCase() + ' ' + path + '`', '', operation.summary + '.', '', operation.description, '', delegation, '',
      '| Required field | Meaning |', '| --- | --- |')
    for (const [field, schema] of Object.entries(contract.components.schemas.DecisionRequest.properties)) {
      page.push('| `' + field + '` | ' + schema.description + ' |')
    }
    page.push('', '**Example request**', '', exampleSetup, '', '```sh',
      operation['x-codeSamples'][0].source, '```', '',
      '| HTTP status | Meaning |', '| --- | --- |')
    for (const [status, response] of Object.entries(operation.responses)) {
      page.push('| ' + status + ' | ' + response.description + ' |')
    }
    const examples = operation.responses['200'].content['application/json'].examples
    page.push('', '**Decision responses**', '',
      ...Object.entries(examples).map(([name, example]) => '- ' + name + ' `' + JSON.stringify(example.value) + '`'), '')
  }
}
page.push('## Service interfaces', '', ...reference)
const docs = new URL('docs/', root)
await mkdir(docs, { recursive: true })
await writeFile(new URL('api.md', docs), page.join('\n').replaceAll('\r\n', '\n'))
await writeFile(new URL('authorization.openapi.json', docs), JSON.stringify(contract, null, 2) + '\n')
