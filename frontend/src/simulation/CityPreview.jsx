import { memo, useId } from 'react'

const MAP_WIDTH = 1200
const MAP_HEIGHT = 620
const BLOCK_SIZE = 22
const districts = [
  'RCCRCRRCR',
  'RCRHRRCCR',
  'CRCRCPRCR',
  'RCRPCRHCR',
  'RCHCRRCRR',
  'CCRRRCCPR',
  'RCPCCHRCR',
  'CRCRRCRCR',
  'RRCRCRCRR',
]
const palettes = [
  { roof: '#536b8b', front: '#334d70', side: '#20354f', trim: '#7289a4' },
  { roof: '#5a697d', front: '#424e63', side: '#28394c', trim: '#858b98' },
  { roof: '#47627d', front: '#304e68', side: '#1c384c', trim: '#7591a7' },
  { roof: '#657183', front: '#49566b', side: '#293b52', trim: '#8595a5' },
]
const hospitalPalette = { roof: '#d1dcdf', front: '#778c9b', side: '#4b6178', trim: '#edf8f9' }

function project(x, y, height = 0) {
  return [600 + (x - y) * 5.55, -126 + (x + y) * 2.75 - height]
}

function polygon(corners) {
  return corners.map(([x, y, height]) => project(x, y, height).join(',')).join(' ')
}

function GroundShape({ x, y, width, depth, height = 0, ...style }) {
  return <polygon {...style} points={polygon([
    [x, y, height], [x + width, y, height], [x + width, y + depth, height], [x, y + depth, height],
  ])} />
}

function PaintedLine({ from, to, ...style }) {
  const [x1, y1] = project(...from)
  const [x2, y2] = project(...to)
  return <line {...style} x1={x1} y1={y1} x2={x2} y2={y2} />
}

function HorizontalCircle({ x, y, radius, ...style }) {
  const [cx, cy] = project(x, y)
  return <ellipse {...style} cx={cx} cy={cy} rx={radius * 7.85} ry={radius * 3.89} />
}

function noise(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function Street({ index, vertical }) {
  const fixed = index * BLOCK_SIZE
  const corner = (distance, offset) => vertical ? [fixed + offset, distance] : [distance, fixed + offset]
  const avenue = index === 3 || index === 5
  const halfWidth = avenue ? 2.35 : 1.65
  const size = districts.length * BLOCK_SIZE + 20
  const start = -20

  return (
    <g>
      <polygon points={polygon([
        corner(start, -halfWidth), corner(size, -halfWidth), corner(size, halfWidth), corner(start, halfWidth),
      ])} fill={avenue ? '#1c2c3b' : '#1a2936'} stroke="#3a4b54" strokeWidth="2.8" />
      <PaintedLine from={corner(start, -halfWidth + 0.25)} to={corner(size, -halfWidth + 0.25)}
        stroke="#617381" strokeWidth=".6" opacity=".7" />
      <PaintedLine from={corner(start, halfWidth - 0.25)} to={corner(size, halfWidth - 0.25)}
        stroke="#54697c" strokeWidth=".6" opacity=".7" />
    </g>
  )
}

function RoadMarkings({ index, vertical }) {
  const fixed = index * BLOCK_SIZE
  const point = (distance, offset) => vertical ? [fixed + offset, distance] : [distance, fixed + offset]

  return Array.from({ length: districts.length }, (_, segment) => {
    const start = segment * BLOCK_SIZE
    return (
      <g key={segment}>
        <PaintedLine from={point(start + 4.4, 0)} to={point(start + 17.6, 0)}
          stroke={index === 3 || index === 5 ? '#ae9c67' : '#788a94'} strokeWidth="1"
          strokeDasharray="4 8" opacity=".65" />
        {[2.65, 3.15, 18.85, 19.35].map((at) => (
          <PaintedLine key={at} from={point(start + at, -1.15)} to={point(start + at, 1.15)}
            stroke="#aab5b9" strokeWidth="1.05" opacity=".63" />
        ))}
      </g>
    )
  })
}

function Windows({ x, y, width, depth, height, seed, color, glass }) {
  const rows = Math.max(1, Math.floor(height / 7))
  const frontColumns = Math.max(2, Math.round(width * 1.04))
  const sideColumns = Math.max(2, Math.round(depth * 0.9))
  const windowColors = ['#e8b36a', '#fff0aa', '#9bdbef', '#c1def0']
  const panes = []

  for (let row = 0; row < rows; row += 1) {
    const elevation = (row + 0.31) * height / rows
    for (const [face, columns, length] of [['front', frontColumns, width], ['side', sideColumns, depth]]) {
      const stride = length / (columns + 0.5)
      for (let column = 0; column < columns; column += 1) {
        const offset = (column + 0.48) * stride
        const value = noise(seed + row * 17 + column * 3 + (face === 'side' ? 53 : 0))
        const lit = value > (face === 'side' ? 0.72 : 0.57)
        const span = stride * (glass ? 0.63 : 0.49)
        const head = elevation + Math.min(glass ? 4.9 : 3.3, height / rows * 0.57)
        const corners = face === 'front'
          ? [[x + offset, y + depth, elevation], [x + offset + span, y + depth, elevation],
            [x + offset + span, y + depth, head], [x + offset, y + depth, head]]
          : [[x + width, y + offset, elevation], [x + width, y + offset + span, elevation],
            [x + width, y + offset + span, head], [x + width, y + offset, head]]

        panes.push(<polygon key={`${row}-${face}-${column}`} points={polygon(corners)}
          fill={lit ? windowColors[Math.floor(noise(seed + row * 11 + column) * windowColors.length)] : color}
          opacity={lit ? 0.89 : 0.57} />)
      }
    }
  }

  return panes
}

function Building({ x, y, width, depth, height, seed, hospital = false, glass = false }) {
  const palette = hospital ? hospitalPalette : palettes[Math.floor(noise(seed + 13) * palettes.length)]
  const [roofX, roofY] = project(x + width / 2, y + depth / 2, height)
  const pitched = !hospital && !glass && height < 26 && noise(seed + 7) > 0.42
  const ridge = y + depth / 2
  const peak = height + 5

  return (
    <g>
      <GroundShape x={x + 0.65} y={y + 0.45} width={width + 1.3} depth={depth + 1.15} fill="#080e19" opacity=".48" />
      <polygon points={polygon([[x + width, y], [x + width, y + depth], [x + width, y + depth, height], [x + width, y, height]])} fill={palette.side} />
      <polygon points={polygon([[x, y + depth], [x + width, y + depth], [x + width, y + depth, height], [x, y + depth, height]])} fill={palette.front} />
      <Windows x={x} y={y} width={width} depth={depth} height={height} seed={seed} color="#102335" glass={glass} />
      <GroundShape x={x} y={y} width={width} depth={depth} height={height} fill={palette.roof} stroke={palette.trim} strokeWidth="1" />
      <GroundShape x={x + 0.35} y={y + 0.35} width={width - 0.7} depth={depth - 0.7} height={height}
        fill="none" stroke="#bfd4e5" strokeWidth=".55" opacity=".42" />
      {pitched && (
        <>
          <polygon points={polygon([[x, y, height], [x + width, y, height],
            [x + width, ridge, peak], [x, ridge, peak]])} fill="#52637d" />
          <polygon points={polygon([[x, ridge, peak], [x + width, ridge, peak],
            [x + width, y + depth, height], [x, y + depth, height]])} fill="#74839b"
            stroke="#91a0ac" strokeWidth=".6" />
          <polygon points={polygon([[x + width, y, height], [x + width, ridge, peak],
            [x + width, y + depth, height]])} fill="#41546c" />
        </>
      )}
      {hospital && (
        <g transform={`translate(${roofX} ${roofY})`}>
          <path d="M 0 -12 19 0 0 12 -19 0Z" fill="#d9364a" stroke="#ff8790" strokeWidth="1.2" />
          <path d="M -7 -4 7 4 M 7 -4 -7 4" stroke="#fff5ed" strokeWidth="3.7" strokeLinecap="round" />
        </g>
      )}
      {!hospital && !pitched && (
        <>
          <GroundShape x={x + width * 0.17} y={y + depth * 0.18} width={width * 0.28} depth={depth * 0.31}
            height={height + 1.9} fill="#243951" stroke={palette.trim} strokeWidth=".65" />
          <GroundShape x={x + width * 0.57} y={y + depth * 0.5} width={width * 0.27} depth={depth * 0.28}
            height={height + 0.5} fill={glass ? '#263e50' : '#63728a'} stroke={palette.trim} strokeWidth=".6" />
          {glass && <PaintedLine from={[x + width * 0.73, y + depth * 0.3, height]}
            to={[x + width * 0.73, y + depth * 0.3, height + 10]} stroke="#a2b4c4" strokeWidth=".85" />}
        </>
      )}
    </g>
  )
}

function Tree({ x, y, seed }) {
  const [cx, cy] = project(x, y)
  const height = 3.5 + noise(seed) * 3.4

  return (
    <g>
      <ellipse cx={cx + 2} cy={cy + 1} rx={height + 1.1} ry={height * 0.44} fill="#051417" opacity=".65" />
      <path d={`M ${cx} ${cy} v -${height}`} stroke="#625e4c" strokeWidth="1.2" />
      <ellipse cx={cx} cy={cy - height} rx={height} ry={height * 0.78} fill={noise(seed + 1) > 0.55 ? '#226247' : '#184b3f'} />
      <ellipse cx={cx - 1.8} cy={cy - height - 1.5} rx={height * 0.51} ry={height * 0.45} fill="#508558" opacity=".68" />
    </g>
  )
}

function Park({ x, y, seed }) {
  const hasPond = x === 3 * BLOCK_SIZE && y === 3 * BLOCK_SIZE

  return (
    <g>
      <GroundShape x={x + 3.8} y={y + 3.8} width={14.4} depth={14.4} fill="#285342" stroke="#72926a" strokeWidth="1.4" />
      <HorizontalCircle x={x + 11} y={y + 11} radius={5.8} fill="#3a654e" stroke="#97a081" strokeWidth="2" />
      {hasPond ? (
        <>
          <HorizontalCircle x={x + 10.8} y={y + 11} radius={4.6} fill="#1b5470" stroke="#4e8da1" strokeWidth="1.6" />
          <HorizontalCircle x={x + 10.2} y={y + 10.7} radius={3.7} fill="#24637e" />
          <PaintedLine from={[x + 11, y + 3.8]} to={[x + 11, y + 5.3]} stroke="#a2a386" strokeWidth="2.3" />
          <PaintedLine from={[x + 11, y + 16.8]} to={[x + 11, y + 18.2]} stroke="#a2a386" strokeWidth="2.3" />
        </>
      ) : (
        <>
          <PaintedLine from={[x + 4.1, y + 11]} to={[x + 17.9, y + 11]} stroke="#a2a386" strokeWidth="2.8" />
          <PaintedLine from={[x + 11, y + 4.1]} to={[x + 11, y + 17.9]} stroke="#a2a386" strokeWidth="2.8" />
          <HorizontalCircle x={x + 11} y={y + 11} radius={2.1} fill="#526f59" stroke="#b5b797" strokeWidth="1.1" />
          <Tree x={x + 11} y={y + 11} seed={seed} />
        </>
      )}
      {[[5, 5], [7.2, 4.6], [16.2, 5], [17.1, 8], [4.9, 12.3], [6.2, 16.5], [9, 17.2], [15.8, 16.5]].map(([dx, dy], index) => (
        <Tree key={index} x={x + dx} y={y + dy} seed={seed + index} />
      ))}
    </g>
  )
}

function Lot({ col, row, kind }) {
  const x = col * BLOCK_SIZE
  const y = row * BLOCK_SIZE
  const seed = col * 91 + row * 31
  const commercial = kind === 'C'
  const hospital = kind === 'H'
  const height = commercial ? 38 + noise(seed) * 46 : 16 + noise(seed) * 32

  return (
    <g>
      <GroundShape x={x + 2.7} y={y + 2.7} width={16.6} depth={16.6} fill="#2b4248" stroke="#576a70" strokeWidth="1.4" />
      {kind === 'P' ? <Park x={x} y={y} seed={seed} /> : (
        <>
          <GroundShape x={x + 3.7} y={y + 3.7} width={14.6} depth={14.6} fill={commercial ? '#3b4d58' : '#284b40'} />
          <Tree x={x + 4.5} y={y + 5} seed={seed} />
          <Tree x={x + 17.2} y={y + 5.5} seed={seed + 1} />
          {hospital ? (
            <>
              <Building x={x + 7.6} y={y + 5.1} width={8.5} depth={6} height={23} seed={seed} hospital />
              <Building x={x + 5.1} y={y + 9.7} width={11.1} depth={5.3} height={34} seed={seed + 13} hospital />
            </>
          ) : (
            <>
              <Building x={x + 6.6} y={y + 5.0} width={commercial ? 9.2 : 7.1} depth={7.0}
                height={height} seed={seed} glass={commercial} />
              <Building x={x + 4.9} y={y + 12.0} width={5.8} depth={4.5} height={height * 0.52}
                seed={seed + 13} />
              {noise(seed + 2) > 0.38 && <Building x={x + 11.1} y={y + 12.1} width={4.9} depth={5.1}
                height={height * 0.41} seed={seed + 17} glass={commercial} />}
            </>
          )}
          <Tree x={x + 5.3} y={y + 17.6} seed={seed + 2} />
          <Tree x={x + 16.9} y={y + 17.1} seed={seed + 3} />
        </>
      )}
      <PaintedLine from={[x + 18.3, y + 17.8, 0]} to={[x + 18.3, y + 17.8, 6]}
        stroke="#b7a98a" strokeWidth="1" />
      <PaintedLine from={[x + 18.5, y + 17.7, 6]} to={[x + 18.1, y + 17.8, 6]}
        stroke="#ffe0a6" strokeWidth="1.85" />
    </g>
  )
}

const lots = districts.flatMap((district, row) => [...district].map((kind, col) => ({ row, col, kind })))
  .filter(({ row, col }) => {
    const [x, y] = project(col * BLOCK_SIZE + 11, row * BLOCK_SIZE + 11)
    return x > -130 && x < MAP_WIDTH + 130 && y > -65 && y < MAP_HEIGHT + 125
  })
  .sort((first, second) => first.row + first.col - second.row - second.col)
const streets = Array.from({ length: districts.length + 1 }, (_, index) => index)

export default memo(function CityPreview() {
  const id = useId()

  return (
    <svg className="city-art" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} preserveAspectRatio="xMidYMid slice"
      role="img" aria-labelledby={`${id}-title ${id}-description`}>
      <title id={`${id}-title`}>Isometric city at dusk</title>
      <desc id={`${id}-description`}>A static city illustration with connected streets, marked crossings, hospitals, residential towers, commercial buildings, and parks.</desc>
      <defs>
        <linearGradient id={`${id}-ground`} x2="0" y2="1">
          <stop stopColor="#182a34" /><stop offset="1" stopColor="#25383d" />
        </linearGradient>
        <radialGradient id={`${id}-shade`} r="65%">
          <stop offset=".38" stopColor="#071523" stopOpacity="0" />
          <stop offset="1" stopColor="#071523" stopOpacity=".58" />
        </radialGradient>
      </defs>
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill={`url(#${id}-ground)`} />
      {streets.map((index) => <Street key={`horizontal-${index}`} index={index} />)}
      {streets.map((index) => <Street key={`vertical-${index}`} index={index} vertical />)}
      {streets.map((index) => <RoadMarkings key={`mark-h-${index}`} index={index} />)}
      {streets.map((index) => <RoadMarkings key={`mark-v-${index}`} index={index} vertical />)}
      <HorizontalCircle x={66} y={66} radius={2.35} fill="#2d4c43" stroke="#9a9e82" strokeWidth="1.3" />
      <HorizontalCircle x={66} y={66} radius={1.45} fill="#37604b" />
      {lots.map((lot) => <Lot key={`${lot.row}-${lot.col}`} {...lot} />)}
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill={`url(#${id}-shade)`} />
    </svg>
  )
})
