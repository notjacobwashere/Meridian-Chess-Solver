'use strict';
// Meridian Staunton. The side planes and curved bases stay legible on small boards.
const forms = {
  p: [
    'M24 61C30 55 33 49 33 42L30 40V37A14 14 0 1 1 50 37V40L47 42C47 49 50 55 56 61Z',
    'M31 34C50 34 50 17 43 12C55 15 57 30 48 36L45 40Q45 52 55 61H27Q42 53 39 40Z',
    'M30 38H50',
  ],
  r: [
    'M21 61L26 55L27 32L19 27V11H29V20H35V11H45V20H51V11H61V27L53 32L54 55L59 61Z',
    'M45 29L61 23V27L53 32L54 55L59 61H24L31 56L44 54Z',
    'M21 27H59M28 32H52M26 55H54',
  ],
  b: [
    'M19 62Q30 54 31 46C14 38 26 23 40 12C54 23 66 38 49 46Q50 54 61 62Z',
    'M43 17C58 36 39 43 31 44L40 47Q39 55 27 61H60Q50 53 49 46C63 38 55 25 43 17',
    'M31 46H49M30 50H50M49 23L38 36',
  ],
  n: [
    'M16 62C17 51 28 48 35 41L39 34L27 39L21 45L14 44L10 37L20 23L22 17L31 15L34 6L43 12C64 14 70 41 63 62Z',
    'M41 14Q66 23 57 56H40Q48 45 44 29Q45 43 31 50L18 62H63Q73 21 41 14',
    'M45 19Q60 27 56 53M40 33L42 27M20 35L17 38',
  ],
  q: [
    'M19 61L24 48L12 22L29 36L26 15L37 34L40 10L44 34L55 15L51 36L68 22L56 48L61 61Z',
    'M19 61Q39 53 41 44L54 34L51 38L65 26L56 48L60 61Z',
    'M24 47Q40 42 56 47M24 52Q40 47 56 52',
  ],
  k: [
    'M18 62L24 48C0 24 23 16 34 30C24 10 56 10 46 30C57 16 80 24 56 48L62 62Z',
    'M23 61Q39 55 40 43Q61 39 59 25C69 29 64 40 56 48L62 62Z',
    'M24 47Q40 41 56 47M23 52Q40 46 57 52M33 29L40 42L47 29',
  ],
};
function piece(symbol, style = prefs.pieceStyle, images = prefs.hideCustom ? null : customSet) {
  const kind = symbol.toLowerCase(),
    white = kind !== symbol;
  const external = images?.[symbol];
  if (external) return '<img alt="" draggable="false" class="man" src="' + external + '"/>';
  const [shape, plane, trim] = forms[kind];
  const flat = style === 'ink';
  const edge = flat ? '#172123' : '#191a1c',
    face = white ? '#fffefb' : flat ? edge : '#343538',
    shade = flat ? face : white ? '#d3d4d4' : '#232426',
    ink = white ? edge : '#f2f2ed';
  const left = kind === 'p' ? 19 : 13,
    right = 80 - left;
  const studs =
    kind === 'b'
      ? [[40, 12]]
      : kind === 'q'
        ? [
            [12, 21],
            [26, 15],
            [40, 10],
            [55, 15],
            [68, 21],
          ]
        : [];
  return `<svg viewBox="0 0 80 80" class="man" aria-hidden="true"><g stroke="${edge}" fill="${face}" stroke-linejoin="round" stroke-linecap="round" stroke-width="3.3">
 ${kind === 'k' ? '<path d="M40 5V17M34 10H46" stroke-width="4.4"/>' : ''}
 <path d="${shape}"/><path d="${plane}" fill="${shade}" stroke="none"/><path d="${shape}" fill="none"/>
 ${studs.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.3" stroke-width="2.7"/>`).join('')}
 <path d="${trim}" stroke="${ink}" stroke-width="2.5" fill="none"/>
 ${kind === 'n' ? `<path d="M25 23L32 21Q31 28 25 25Z" stroke="none" fill="${ink}"/>` : ''}
 <path d="M${left} 70V67Q${left + 1} 59 ${left + 7} 59H${right - 7}Q${right - 1} 59 ${right} 67V70Z"/>
 <path d="M${left + 2} 67H${right - 2}" stroke="${shade}" stroke-width="2.7"/>
 ${white ? '' : `<path d="M${left + 7} 60H${right - 7}" stroke="${ink}" stroke-width="2.2"/>`}
 </g></svg>`;
}
const paths = {
  palette: 'M4 4H20V20H4ZM4 12H20M12 4V20M7 7H9V9H7ZM15 15H17V17H15Z',
  history: 'M3 12A9 9 0 1 1 6 19M3 5V12H10M12 7V12L16 15',
  tune: 'M4 17H20M4 7H20M8 4V10M16 14V20',
  display: 'M3 4H21V17H3ZM8 21H16M12 17V21',
  update: 'M3 12A9 9 0 1 1 6 19M3 5V12H10M12 7V15M9 12L12 15L15 12',
  pen: 'M14 6L18 10M4 20L9 19L21 7L17 3L5 15L4 20Z',
  study: 'M3 20V5M3 20H21M7 15L11 10L15 13L21 5M16 5H21V10',
  share: 'M3 4H21V17H15M9 17H3V4M12 21V9M8 13L12 9L16 13',
  practice:
    'M15 21V19A4 4 0 0 0 11 15H7A4 4 0 0 0 3 19V21M13 7A4 4 0 1 1 5 7A4 4 0 0 1 13 7M16 4Q21 7 16 10M17 15Q22 16 21 21',
  edit: 'M4 4H20V20H4ZM4 12H20M12 4V20M4 4H12V12H4ZM12 12H20V20H12Z',
  settings:
    'M3 6H12M16 6H21M3 12H6M10 12H21M3 18H14M18 18H21M16 6A2 2 0 1 0 12 6A2 2 0 1 0 16 6M10 12A2 2 0 1 0 6 12A2 2 0 1 0 10 12M18 18A2 2 0 1 0 14 18A2 2 0 1 0 18 18',
  import: 'M12 3V15M7 10L12 15L17 10M4 15V20H20V15',
  export: 'M12 15V3M7 8L12 3L17 8M4 15V20H20V15',
  flip: 'M3 9L7 5L11 9M7 5V16Q7 19 10 19H12M21 15L17 19L13 15M17 19V8Q17 5 14 5H12',
  prev: 'M15 5L8 12L15 19',
  next: 'M9 5L16 12L9 19',
  first: 'M17 5L10 12L17 19M6 5V19',
  last: 'M7 5L14 12L7 19M18 5V19',
  plus: 'M12 5V19M5 12H19',
  close: 'M6 6L18 18M6 18L18 6',
  cpu: 'M5 5H19V19H5ZM9 9H15V15H9ZM9 2V5M15 2V5M9 19V22M15 19V22M2 9H5M2 15H5M19 9H22M19 15H22',
  bolt: 'M14 2L4 14H11L10 22L20 10H13Z',
  balance: 'M3 18H21M12 18V5M4 7H20M4 7L1 14Q4 17 7 14ZM20 7L17 14Q20 17 23 14Z',
  max: 'M3 19L9 8L12 13L16 5L22 19ZM12 13L10 16',
  play: 'M6 4L20 12L6 20Z',
  stop: 'M5 5H19V19H5Z',
  arrow: 'M4 12H20M13 5L20 12L13 19',
  lines: 'M3 6H5M3 12H5M3 18H5M9 6H21M9 12H21M9 18H21',
  copy: 'M8 8H20V21H8ZM15 5V3H4V16H5',
  trash: 'M4 6H20M6 6L7 21H17L18 6M9 6V3H15V6M10 10V17M14 10V17',
  check: 'M4 12L10 18L20 6',
  book: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
  branch: 'M6 4V20M6 16Q18 16 18 5M14 9L18 5L22 9',
  expand: 'M6 9L12 15L18 9',
  clock: 'M21 12A9 9 0 1 0 3 12A9 9 0 1 0 21 12M12 7V12L16 14',
  undo: 'M8 4L3 9L8 14M4 9H14A6 6 0 0 1 14 21H9',
  redo: 'M16 4L21 9L16 14M20 9H10A6 6 0 0 0 10 21H15',
};
function icon(name, size = 18) {
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" aria-hidden="true" fill="' +
    (['play', 'stop'].includes(name) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
