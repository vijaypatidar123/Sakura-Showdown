const paths = {
  target: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4',
  move: 'M2 12h20m-10-10v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3m-6 14 3 3 3-3',
  cpu: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
  path: 'M4 20 13 4l7 16-8-3-8 3Zm8-3 1-13M4 9l3-5m10 0 3 5',
  moon: 'M20.8 14.2A9.6 9.6 0 1 1 10 3.1a7.7 7.7 0 0 0 10.8 11ZM18 3v6m-3-3h6',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  next: 'm7 5 7 7-7 7m6-14 7 7-7 7',
  back: 'm11 5-7 7 7 7M4 12h17',
  settings:
    'm10 2h4l1 3 2 1 3-.4 2 3.6-2 2v2l2 2-2 3.5-3-.6-2 1-1 3h-4l-1-3-2-1-3 .6-2-3.5 2-2v-2l-2-2 2-3.6L7 6l2-1zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.3',
  pause: 'M8 5v14m8-14v14',
  cross: 'M5 5l14 14m0-14L5 19',
  trophy: 'M6 3h12v5a6 6 0 0 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 2v6m-5 1h10',
  moves: 'm2 5 10 2v15l-10-3zM22 5 12 7v15l10-3z',
  sound: 'M3 9h4l6-5v16l-6-5H3zM16 8q5 4 0 8m3-11q7 7 0 14',
  play: 'M6 3v18l14-9z',
};
// Filled silhouettes keep the combat controls legible at thumb size.
const actions = {
  light:
    'M7.8 12.7Q16 6.1 22.9 1.1Q21.6 6 10.4 15.3ZM4.5 10.9L6 12.4L11.6 18L13.1 19.5L9.6 19.3L7.4 17.7L3 22.9L1.1 21L6.3 16.6L4.7 14.4ZM12.4 15.5Q19 9.9 22 5Q20.3 11.5 14.2 17Z',
  heavy:
    'M1 1L7 2L12 8L17 2L23 1L22 7L16 12L18 14L20 12L21 15L19 17L23 21L21 23L17 19L15 21L12.5 20L14 18L12 16L10 18L11.5 20L9 21L7 19L3 23L1 21L5 17L3 15L4 12L6 14L8 12L2 7ZM4.5 4.5L14.7 16.7L16.7 14.7Z',
  guard:
    'M12 1L22 5L20.8 13Q19.6 18.7 12 23Q4.4 18.7 3.2 13L2 5ZM12 4L5 6.8L5.9 12Q6.8 16 12 19.6ZM13.6 5.9L18.4 7.8L17.4 13L16.8 9Z',
  super:
    'M11.5 1H20L13.1 9.2H20L5.5 23.5L9.9 13.3H4ZM4.2 3L8.1 3.4L1.1 10.7ZM21.4 12L19.1 18.6L12.4 21.5Z',
  skill:
    'M9.2 1Q16.6 3.6 15.5 10.2Q17.8 9.1 18 6.3C24.4 14.9 20.8 21.5 13.9 22.5Q16.8 18.9 12.8 13.5Q12.4 16.8 9.6 18Q8.5 17.3 8.2 15.6Q6.8 19.4 10.4 22.7C3 22 0 15.8 5.4 8Q5.4 10.7 7.4 11.3Q11.6 6 9.2 1Z',
  star: 'M12 .4L15.7 5L14.5 8L23.6 12L19 15.7L16 14.5L12 23.6L8.3 19L9.5 16L.4 12L5 8.3L8 9.5ZM12 9.8A2.2 2.2 0 1 0 12 14.2A2.2 2.2 0 1 0 12 9.8Z',
  kick: 'M4.2 3A2.8 2.8 0 1 0 4.2 8.6A2.8 2.8 0 1 0 4.2 3ZM2 13L5.5 9L10 8L12.6 4.9L13.8 6.9L11 10.5L9.5 11.5L12 12.6L20 5L20 2L22.9 1L23.2 7L13 16.2L10.8 21L5.6 22.7L4 21L8 19L8.6 16.3L5.6 12.8L2 16Z',
  dodge:
    'M16.4 3.1A2.9 2.9 0 1 0 16.4 8.9A2.9 2.9 0 1 0 16.4 3.1ZM3 6.2L11.8 6.9L16.8 11.7L22.8 8.9L19.5 13.6L15.8 14.2L13.5 12.4L11.7 14.4L16.7 16.5L14.9 22.5L13.1 22.3L13.2 18.3L6.9 16L1 21.5L0.6 19L5.4 13.3L9.5 9.7L1.1 9.1ZM2 2.7L11.7 3.6L11.2 5.3L5 4.8Z',
  grab: 'M1.5 12Q2.6 10.4 4 11.5L7 14L5.3 6Q5.1 4 7.7 4.3L10.1 11L9.1 3Q9.1 1 11.8 1.2L13.2 10.2L13.8 3Q14.2 1.4 16.6 2.7L16 11L18.6 6Q20 4.3 21.6 6.4L19.5 14.7L17.9 18.5L9.2 19.3ZM9.5 20.5L18.2 19.7L18 22.2L10.3 23ZM8.4 15.5L12.2 12.3L16.3 13.2L12.4 14.4L10.9 17.8Z',
};
export const icon = (id) => {
  const paint = actions[id]
    ? 'fill="currentColor" fill-rule="evenodd"'
    : `fill="none" stroke="currentColor" stroke-width="${id === 'pause' ? 4 : 1.9}" stroke-linejoin="round" stroke-linecap="round"`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true" ${paint}><path d="${actions[id] || paths[id]}"/></svg>`;
};
const petal = 'M33 28 Q16 16 27 3 L33 8 L39 3 Q50 16 33 28Z';
export const crest =
  '<svg class="crest" viewBox="0 0 66 66" aria-hidden="true" fill="#ffd1db">' +
  Array.from(
    { length: 5 },
    (_, i) => '<path transform="rotate(' + i * 72 + ' 33 33)" d="' + petal + '"/>',
  ).join('') +
  '<circle cx="33" cy="33" r="4" fill="#ffc456"/></svg>';
export const button = (act, label, ico = act, cls = 'square') =>
  '<button class="' +
  cls +
  '" data-act="' +
  act +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '">' +
  icon(ico) +
  (cls === 'square' ? '' : '<span>' + label + '</span>') +
  '</button>';
