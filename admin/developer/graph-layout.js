const svgNS = 'http://www.w3.org/2000/svg'
function element(tag, attrs, text) {
  const el = document.createElementNS(svgNS, tag)
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
  if (text !== undefined) el.textContent = text
  return el
}

function nodeShape(node, { x, y }) {
  const group = element('g', { class: 'entity ' + node.kind.toLowerCase(), transform: `translate(${x} ${y})`,
    role: 'img', 'aria-label': node.kind + ' ' + node.id })
  group.append(element('title', {}, node.kind + ' · ' + node.id), element('circle', { r: 44 }),
    element('text', { y: 0 }, node.kind), element('text', { class: 'short-id', y: 17 }, node.id.slice(0, 8)))
  return group
}

function edgeShape(edge, positions) {
  const start = positions.get(edge.source), end = positions.get(edge.target)
  const dx = end.x - start.x, dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  const ux = dx / length, uy = dy / length
  const bend = { x: uy, y: -ux }
  const x1 = start.x + ux * 41 + bend.x * 17, y1 = start.y + uy * 41 + bend.y * 17
  const x2 = end.x - ux * 42 + bend.x * 17, y2 = end.y - uy * 42 + bend.y * 17
  const mx = (start.x + end.x) / 2, my = (start.y + end.y) / 2
  const cx = mx + bend.x * 54, cy = my + bend.y * 54
  const group = element('g', { class: 'edge', role: 'img', 'aria-label': edge.source + ' ' + edge.type + ' ' + edge.target })
  group.append(element('path', { d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}` }),
    element('text', { x: mx + bend.x * 45, y: my + bend.y * 45 + 4 }, edge.type))
  return group
}

// Ownership is one-to-one. Lay each pair out together and give an isolated endpoint its own space.
export function drawMap(drawing, scene, { nodes, edges }, viewportWidth) {
  const byKey = new Map(nodes.map(n => [n.key, n]))
  const partner = new Map()
  for (const edge of edges) {
    if (edge.type === 'owns') partner.set(edge.source, edge.target)
    else if (edge.type === 'owned_by') partner.set(edge.target, edge.source)
  }
  const placed = new Set()
  const groups = []
  for (const account of nodes.filter(n => n.kind === 'Account')) {
    const profile = byKey.get(partner.get(account.key))
    const group = profile && !placed.has(profile.key) ? [account, profile] : [account]
    groups.push(group)
    for (const n of group) placed.add(n.key)
  }
  for (const n of nodes) if (!placed.has(n.key)) groups.push([n])

  const width = Math.max(320, viewportWidth)
  const columns = Math.max(1, Math.min(groups.length, Math.floor(width / 370)))
  const cell = Math.min(440, width / columns)
  const rows = Math.ceil(groups.length / columns)
  const height = Math.max(340, rows * 170 + 36)
  const positions = new Map()
  groups.forEach((group, index) => {
    const row = Math.floor(index / columns)
    const inRow = Math.min(columns, groups.length - row * columns)
    const center = width / 2 + (index % columns - (inRow - 1) / 2) * cell
    const y = height / 2 + (row - (rows - 1) / 2) * 170
    group.forEach((n, i) => positions.set(n.key, { x: center + (i - (group.length - 1) / 2) * cell * 0.54, y }))
  })
  drawing.setAttribute('viewBox', `0 0 ${width} ${height}`)
  scene.replaceChildren(...edges.map(e => edgeShape(e, positions)), ...nodes.map(n => nodeShape(n, positions.get(n.key))))
}
