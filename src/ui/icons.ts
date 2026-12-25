// Line icons in one hand, and small linocut vignettes for the cards.
export const I = {
  paper: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2"/><path d="M7 8.5h7M7 12h3M12 12h2M7 15.5h7"/>',
  hand: '<path d="M7 4h9l2 2v13H7z"/><path d="M4.500 7.500v11.500M12.500 9l1.800 3-1.800 3-1.800-3z"/>',
  lab: '<path d="M10 4h4M11 4v6l-5 8.200A1.200 1.200 0 0 0 7 20h10a1.200 1.200 0 0 0 1-1.800L13 10V4"/><path d="M8.500 15.500h7"/>',
  book: '<path d="M12 6.500C10 5 7 5 4.500 5.500v13C7 18 10 18 12 19.500c2-1.500 5-1.500 7.500-1v-13C17 5 14 5 12 6.500zM12 6.500v13"/>',
  dome: '<path d="M4.500 17.500V13a7.500 7.500 0 0 1 15 0v4.500M3 17.500h18v2.500H3zM12 5.500V4"/><path d="M7.500 17c1.500-3 3-3 4.500-1.500S15 13 17 16.500"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"/>',
  lock: '<path d="M6.500 11h11v8.500h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lens: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>',
  pin: '<path d="M12 21s-6-5.500-6-10.500a6 6 0 0 1 12 0C18 15.500 12 21 12 21z"/><circle cx="12" cy="10.500" r="2"/>',
  heart: '<path d="M12 19s-7-4.300-7-9.200A3.800 3.800 0 0 1 12 7.500a3.800 3.800 0 0 1 7 2.300C19 14.700 12 19 12 19z"/>',
  pen: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>',
  brain:
    '<circle cx="6" cy="7" r="1.800"/><circle cx="6" cy="17" r="1.800"/><circle cx="12" cy="12" r="1.800"/><circle cx="18" cy="7" r="1.800"/><circle cx="18" cy="17" r="1.800"/><path d="M7.600 8l3 3M7.600 16l3-3M13.500 11l3-3M13.500 13l3 3"/>',
  tree: '<path d="M12 20v-6M12 14c0-4-6-2-6-7M12 14c0-4 6-2 6-7M12 14V5"/>',
  eye: '<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/>',
  bone: '<path d="M7 9.500a2 2 0 1 1 2.500-2.500l7.500 7.500a2 2 0 1 1-2.500 2.500z"/><path d="M7 9.500l7.500 7.500M9.500 7l7.500 7.500"/>',
  sound: '<path d="M4 10v4h3l4 4V6l-4 4zM15 9a4 4 0 0 1 0 6M17.500 6.500a8 8 0 0 1 0 11"/>',
  star: '<path d="M12 4l2.300 5 5.200.600-3.900 3.600 1.100 5.300-4.700-2.700-4.700 2.700 1.100-5.300L4.500 9.600 9.700 9z"/>',
  jar: '<path d="M8 4h8M8.500 4v2.500C6.500 7.500 6 9 6 11v7a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7c0-2-.500-3.500-2.500-4.500V4"/><path d="M6 13h12"/>',
};
/** card vignettes: black shapes and white cuts, drawn on a 120 × 84 block */
const hill = '<path d="M0 70Q24 44 46 58T84 50T120 60V84H0Z"/>',
  cut = (s: string) => `<g class="cut">${s}</g>`,
  sun = (x: number, y: number, r: number, n = 12) =>
    `<circle cx="${x}" cy="${y}" r="${r}"/>` +
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283,
        c = Math.cos(a),
        s = Math.sin(a),
        l = i % 2 ? r * 1.65 : r * 2.1;
      return `<path class="ln" d="M${(x + c * r * 1.25).toFixed(1)} ${(y + s * r * 1.25).toFixed(1)}L${(x + c * l).toFixed(1)} ${(y + s * l).toFixed(1)}"/>`;
    }).join('');
const drops = (n: number, a = 0) =>
    Array.from({ length: n }, (_, i) => {
      const x = 8 + ((i * 37) % 108),
        y = 8 + ((i * 23) % 44);
      return `<path class="ln" d="M${x} ${y}l${-3 + a} 9"/>`;
    }).join(''),
  waves = (y: number, k = 3) =>
    Array.from({ length: k }, (_, j) => `<path class="ln" d="M0 ${y + j * 8}` + 'q7.500-6 15 0t15 0t15 0t15 0t15 0t15 0t15 0t15 0"/>').join(
      '',
    ),
  tree = (x: number, y: number, s: number) =>
    `<path d="M${x - s} ${y}q-${s * 0.4}-${s} ${s * 0.5}-${s * 1.4}q${s * 0.2}-${s} ${s}-${s * 0.7}q${s}-${s * 0.2} ${s * 0.8} ${s * 0.9}q${s * 0.7} ${s * 0.7}-${s * 0.2} ${s * 1.2}z"/><path d="M${x - 1.5} ${y - 2}h3v${s}h-3z"/>`,
  fir = (x: number, y: number, s: number) =>
    `<path d="M${x} ${y - s * 2}l${s * 0.8} ${s}h-${s * 0.4}l${s * 0.7} ${s}h-${s * 2.2}l${s * 0.7}-${s}h-${s * 0.4}z"/>`,
  blade = (x: number, y: number, h: number, b: number) =>
    `<path d="M${x} ${y}q${b * 0.3}-${h * 0.6} ${b}-${h}q-${b * 0.2} ${h * 0.6}-${b - 2.5} ${h}z"/>`,
  grass = (y: number, n = 13) =>
    Array.from({ length: n }, (_, i) => blade(4 + i * 9.2, y, 14 + ((i * 7) % 12), ((i * 5) % 9) - 4)).join(''),
  beast = (x: number, y: number, s: number, neck = 0) =>
    `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14-4q0-9 10-9q8 0 11 ${3 - neck}q2-${7 + neck} 8-${7 + neck}q5 0 5 4q0 3-5 3q-2 ${8 + neck} -5 ${10 + neck}l-1 10h-3l-1-8h-9l-1 8h-3l-1-9q-6 3-9-1q2-1 4-4z"/></g>`,
  snow = (n: number) =>
    Array.from({ length: n }, (_, i) => `<circle cx="${((i * 41) % 118) + 2}" cy="${((i * 29) % 60) + 3}" r="${1 + (i % 3) * 0.6}"/>`).join(
      '',
    );
export const ART: Record<string, string> = {
  warm: sun(60, 26, 11, 16) + hill + cut('<path class="ln" d="M14 74q8-5 16 0t16 0M66 70q8-5 16 0t16 0"/>'),
  cold: snow(26) + hill + cut('<path d="M20 58q12-10 24 0q-6 4-12 2t-12-2zM74 53q10-6 20 2q-10 4-20-2z"/>') + fir(98, 58, 9),
  winters: sun(28, 26, 9, 10) + '<path d="M59 0h2v84h-2z"/>' + `<g transform="translate(60 0) scale(.5 1)">${snow(24)}</g>` + hill,
  even: '<circle cx="60" cy="40" r="27" class="ln"/><path d="M60 40l0-20M60 40h16" class="ln"/><path d="M33 40h-8M95 40h-8M60 13V6M60 74v-7" class="ln"/>',
  ashcloud:
    '<path d="M14 40q-8-16 10-18q4-16 22-10q14-12 28 2q20-6 22 10q16 4 6 18z"/>' +
    cut('<path class="ln" d="M22 30q10-8 20 0t20 0t20 0M30 36q10-6 20 0t20 0"/>') +
    drops(9, 3) +
    hill,
  drought:
    sun(92, 20, 9, 10) +
    '<path d="M0 46h120v38H0z"/>' +
    cut('<path class="ln" d="M10 46l12 14-6 24M22 60l26 4 8-18M48 64l4 20M56 46l22 16 30-4M78 62l-6 22M108 58l12 12"/>'),
  rains: '<path d="M10 26q-6-14 12-15q8-12 24-5q16-8 26 4q18-3 18 10q12 2 6 12H16z"/>' + drops(16) + waves(66, 3),
  rise: waves(22, 8) + '<path d="M44 40q16-20 34 0z"/>' + tree(60, 32, 7),
  fall:
    '<path d="M0 40q30 14 56 24t64-8v28H0z"/>' +
    cut('<path class="ln" d="M20 58q8-3 14 2M50 70q10-4 18 2M84 66q8-4 14 0"/>') +
    waves(16, 2) +
    '<path class="ln" d="M60 28v18M54 40l6 8 6-8"/>',
  spring:
    hill +
    '<path class="ln" d="M58 58q-3-22 0-34M58 30q-14-10-20 6M58 30q14-10 20 6M58 24q-6-14-14-8M58 24q6-14 14-8"/>' +
    cut(waves(66, 1)),
  bridge: waves(54, 4) + '<path d="M0 50q60-22 120 0v8q-60-20-120 0z"/>' + beast(56, 36, 0.8),
  ravine: '<path d="M0 30h50l-6 14 8 12-10 28H0zM120 30H66l6 12-10 14 8 28h50z"/>' + tree(22, 28, 8) + beast(94, 24, 0.7),
  ridge:
    '<path d="M0 84l22-30 10 8 20-42 12 20 10-12 18 32 10-6 18 30z"/>' +
    cut('<path class="ln" d="M52 22l-6 26 8 12M74 34l-2 20 8 14M24 58l-4 14"/>'),
  slide:
    '<path d="M0 10q40 6 62 34t58 30v10H0z"/>' +
    cut('<path class="ln" d="M12 22q26 6 40 28M10 38q18 6 30 24"/>') +
    '<circle cx="76" cy="40" r="5"/><circle cx="90" cy="54" r="7"/><circle cx="66" cy="28" r="3"/><circle cx="104" cy="60" r="4"/>',
  level:
    '<path class="ln" stroke-dasharray="4 4" d="M6 60Q34 4 60 40T114 56"/><path d="M0 64Q30 40 60 56T120 62V84H0z"/><path class="ln" d="M40 18v18M35 30l5 7 5-7"/>',
  fire:
    '<path d="M20 66q-8-20 8-30q0 12 8 12q-2-26 18-40q-2 22 12 28q4-8 0-16q22 14 16 46z"/>' +
    cut('<path d="M42 66q-4-14 8-22q2 10 8 12q6 2 2 10z"/>') +
    '<path d="M0 66h120v18H0z"/>' +
    tree(104, 58, 9),
  blight:
    grass(70, 13) +
    '<path d="M0 70h120v14H0z"/>' +
    cut(
      '<circle cx="18" cy="60" r="2"/><circle cx="37" cy="56" r="2.500"/><circle cx="64" cy="60" r="2"/><circle cx="83" cy="54" r="2.500"/><circle cx="101" cy="61" r="2"/>',
    ) +
    '<path class="ln" d="M30 20l60 24M90 20L30 44"/>',
  seeds:
    '<path d="M60 10q-20 0-24 20h48q-4-20-24-20z"/>' +
    '<ellipse cx="46" cy="44" rx="4" ry="6"/><ellipse cx="62" cy="50" rx="4" ry="6"/><ellipse cx="77" cy="42" rx="4" ry="6"/>' +
    '<path d="M0 66h120v18H0z"/>' +
    cut('<path class="ln" d="M46 78v-8q-6-2-6-6M46 72q5-2 6-6M80 80v-10q-6-2-6-6M80 72q5-2 6-6"/>'),
  leaf:
    '<path d="M60 8q36 18 24 52q-10 18-24 18t-24-18Q24 26 60 8z"/>' +
    cut(
      '<path class="ln" d="M60 14v62M60 34l14-8M60 46l18-8M60 58l14-6M60 34l-14-8M60 46l-18-8M60 58l-14-6"/><circle cx="48" cy="40" r="4"/><circle cx="72" cy="54" r="5"/><circle cx="66" cy="28" r="3"/>',
    ),
  bloom:
    waves(50, 4) +
    '<ellipse cx="34" cy="48" rx="17" ry="5"/><ellipse cx="82" cy="54" rx="20" ry="6"/><path d="M34 46q-10-8-6-18q6 4 6 10q0-8 6-10q4 10-6 18zM82 52q-12-10-7-22q7 5 7 12q0-9 7-12q5 12-7 22z"/>',
  tubers:
    '<path d="M0 26h120v58H0z"/>' +
    grass(27, 13) +
    cut(
      '<path d="M28 34q14 2 10 18t-12 18q-10-4-8-18t10-18zM66 32q18 4 12 22t-14 22q-12-6-9-22t11-22zM100 36q10 4 7 14t-9 14q-7-4-5-14t7-14z"/>',
    ),
  manure:
    '<path d="M0 54h120v30H0z"/>' +
    grass(55, 13) +
    '<path d="M38 18l28 28-6 6-28-28q-8 0-7-7t7-4q1-7 7-6t-1 11zM66 46q-1-8 6-8t5 7q7 1 6 7t-9 4z"/>',
  fever:
    beast(58, 46, 1.9) +
    '<circle cx="24" cy="20" r="5"/><circle cx="96" cy="16" r="7"/><circle cx="104" cy="40" r="4"/><circle cx="14" cy="42" r="4"/>' +
    '<path d="M0 74h120v10H0z"/>',
  pox: [
    [22, 24, 9],
    [60, 18, 12],
    [96, 30, 10],
    [38, 54, 11],
    [78, 56, 9],
  ]
    .map(([x, y, r]) => sun(x, y, r * 0.6, 8))
    .join(''),
  clean: '<path class="ln" d="M4 24h70q14 0 12-10t-12-6M4 38h94q14 0 13 11t-13 8M4 52h56q12 0 11 10t-11 8"/>' + tree(100, 74, 6),
  raft: waves(60, 3) + '<path d="M22 52h74l-6 8H28z"/><path d="M58 52V14l24 26H62v12z"/>' + beast(40, 40, 0.8),
  hunters:
    waves(62, 3) +
    '<path d="M20 54h80l-6 8H26z"/>' +
    '<path d="M36 52q-4-22 18-26l4-10 6 8q20 0 28 12l-8 5q-14 2-20 0q-2 8-12 11z"/>' +
    cut('<circle cx="66" cy="31" r="2"/><path d="M80 38l3 5 2-6 3 4 1-6z"/>'),
  cousins: hill + beast(34, 46, 1.1) + beast(82, 40, 1.1, 6) + '<path class="ln" d="M48 18q12-10 24 0"/>',
  longnights:
    '<path d="M0 0h120v84H0z"/>' +
    cut(
      '<path d="M74 12a22 22 0 1 0 14 36a26 26 0 0 1-14-36z"/><circle cx="20" cy="18" r="1.500"/><circle cx="34" cy="44" r="1"/><circle cx="102" cy="22" r="1.500"/><circle cx="96" cy="60" r="1"/><circle cx="16" cy="62" r="1.200"/>',
    ),
  white: sun(60, 40, 15, 24),
  dim:
    '<path d="M18 74V46a42 40 0 0 1 84 0v28z"/>' +
    cut('<path class="ln" d="M28 70V48a32 30 0 0 1 14-24M40 70V50a20 20 0 0 1 8-16"/>') +
    '<path d="M10 74h100v8H10z"/>',
  spark:
    '<path d="M66 4L36 46h20l-8 34 36-46H62z"/>' +
    '<path class="ln" d="M14 20l10 6M10 42h12M16 64l10-6M106 20l-10 6M110 42H98M104 64l-10-6"/>',
  heavy:
    '<path d="M46 14h28l12 50H34z"/><path d="M50 14a10 9 0 0 1 20 0" class="ln"/><path d="M0 64h120v20H0z"/>' +
    cut('<path class="ln" d="M34 72q26 8 52 0"/>'),
  hush:
    '<path d="M40 20q22-14 34 8t-10 30q-6 6-8 14q-10 8-16-4"/>' +
    cut('<path class="ln" d="M46 30q12-10 20 4t-8 20"/>') +
    '<path class="ln" d="M12 14l96 58"/>',
  noscent:
    '<path class="ln" d="M8 30q12-10 24 0t24 0M8 46q12-10 24 0t24 0M8 62q12-10 24 0t24 0" stroke-dasharray="5 5"/><path d="M72 62q-2-10 10-14q10-16 14-30q14 26 12 42q-2 10-14 8t-22-6z"/>',
  buoyant: waves(46, 5) + beast(58, 40, 1.3),
};

for (const k of Object.keys(ART)) ART[k] = ART[k].replace(/--(?=[\d.])/g, ' '); // a minus before a negative number
