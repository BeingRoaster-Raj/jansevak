// Self-contained vector scenes. All drawing inputs are fixed design values.
const teal = "#087568",
  ink = "#123747",
  blue = "#255369",
  foam = "#d5faf0",
  light = "#6be6bc",
  sun = "#ffb442",
  orange = "#f47c3f",
  red = "#de5443",
  white = "#ffffff",
  skin = "#bd6841",
  deep = "#924029"
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("")
const R = (x, y, w, h, c, b = 0) =>
  '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + b + '" fill="' + c + '"/>'
const E = (x, y, w, h, c) =>
  '<ellipse cx="' + x + '" cy="' + y + '" rx="' + w + '" ry="' + h + '" fill="' + c + '"/>'
const P = (d, c, w = 0) =>
  '<path d="' +
  d +
  '" fill="' +
  (w ? "none" : c) +
  '" stroke="' +
  (w ? c : "none") +
  '" stroke-width="' +
  w +
  '"/>'
const G = (x, y, art, a = 0, k = 1) =>
  '<g transform="translate(' + x + " " + y + ") rotate(" + a + ") scale(" + k + ')">' + art + "</g>"
const L = (x, y, t, size, c = ink) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" text-anchor="middle" font-weight="bold" font-size="' +
  size +
  '" font-family="Segoe UI,Arial,sans-serif" fill="' +
  c +
  '">' +
  t +
  "</text>"
function animate(type, values, seconds, art) {
  const opacity = type === "opacity"
  const initial = opacity ? 'opacity="' + values[0] + '"' : 'transform="' + type + "(" + values[0] + ')"'
  const node = opacity
    ? 'animate attributeName="opacity"'
    : 'animateTransform attributeName="transform" type="' + type + '"'
  return (
    "<g " +
    initial +
    "><" +
    node +
    ' values="' +
    values.join(";") +
    '" dur="' +
    seconds +
    's" repeatCount="indefinite"/>' +
    art +
    "</g>"
  )
}
const turn = (angles, s, art) => animate("rotate", angles, s, art)
const move = (vals, s, art) => animate("translate", vals, s, art)
const fade = (vals, s, art) => animate("opacity", vals, s, art)
const bob = (h, s, art) => move(["0 0", "0 " + -h, "0 0"], s, art)
const pulse = (art) => fade([0.25, 1, 0.25], 1.2, art)
function tree(x, k) {
  return G(
    x,
    197,
    P("M0 0V-44", "#487d7b", 4) +
      E(0, -48, 18, 27, "#4aba92") +
      E(-5, -55, 12, 18, "#8ad8a4") +
      P("M0 -12V-43M0 -28L8 -36", "#368c75", 2),
    0,
    k,
  )
}
function cloud(x, y, k) {
  return G(x, y, R(-23, 0, 50, 9, "#fff", 5) + E(-6, 0, 11, 11, white) + E(8, 0, 8, 8, white), 0, k)
}
function bg(n, side = false) {
  const sx = [73, 328, 86, 308, 65, 92][n]
  return (
    (side ? "" : E(sx, 57, 33, 33, "#fff7d6") + E(sx, 57, 25, 25, "#ffd374")) +
    move(["-6 0", "9 0", "-6 0"], 4.8, cloud(57, 69, 0.82) + cloud(333, 39, 0.93) + cloud(207, 23, 0.51)) +
    many(12, (i) => {
      let y = [123, 110, 130, 147, 114, 122, 133, 142, 112, 136, 100, 119][(i + n) % 12]
      return G(
        i * 36 - 8,
        y,
        R(0, 0, 33, 98, i % 2 ? "#b3dfd9" : "#c1e7dc", 3) +
          R(7, -5, 18, 6, "#b3dfd9", 2) +
          many(12, (j) => R(5 + 9 * (j % 3), 7 + 11 * Math.floor(j / 3), 5, 6, "#dcf5eb", 1)),
      )
    }) +
    many(25, (i) => E(i * 17, 192, 16, 19 + (i % 3) * 5, "#82cea9")) +
    tree(27, 1.18) +
    tree(58, 0.75) +
    tree(377, 1.14) +
    tree(351, 0.66) +
    R(0, 193, 400, 11, "#dcefd9") +
    R(0, 204, 400, 36, "#81afb0") +
    R(0, 204, 400, 3, "#619399") +
    many(8, (i) => R(54 * i - 6, 224, 29, 4, "#e2f7ef", 2)) +
    (side ? "" : E(200, 198, 138, 5, "#9acabc"))
  )
}
function cone(x, y, k = 1) {
  return G(
    x,
    y,
    P("M-12 -3L-3 -34H3L12 -3Z", orange) + P("M-6 -23H6L8 -16H-8Z", white) + R(-16, -6, 32, 6, ink, 3),
    0,
    k,
  )
}
function spanner() {
  return (
    P("M0 10V-24", "#abc7ca", 7) + P("M-7 -30L-6 -23Q0 -17 6 -23L7 -30", "#d9e9e8", 5) + E(0, 8, 2, 2, ink)
  )
}
function person(x, y, mode) {
  const guard = mode === "guard",
    tech = mode === "tech" || mode === "gear",
    sit = mode === "wait",
    net = mode === "net",
    lost = mode === "lost"
  const shirt = guard ? blue : teal,
    cap = guard ? ink : tech ? sun : teal
  const shoes = (a, b) => G(a, b, R(-6, -6, 22, 9, ink, 4) + R(-6, 1, 23, 3, white, 1))
  let legs = sit
    ? P("M-3 -9H21L27 23", blue, 13) + shoes(27, 23) + P("M-10 -6L9 -2L5 24", ink, 13) + shoes(5, 24)
    : P("M6 -48L11 -23L16 -5", blue, 14) +
      shoes(16, -4) +
      P("M-4 -48L-8 -26L-15 -5", ink, 14) +
      shoes(-15, -4)
  let back = guard ? P("M10 -73L26 -58L14 -43", deep, 8) : P("M6 -70L25 -55L12 -45", deep, 8)
  let body = R(-13, -84, 31, 45, shirt, 9) + R(-14, -48, 33, 6, ink, 2) + R(4, -47, 7, 4, sun, 1)
  if (tech) body += R(-10, -81, 6, 33, sun, 2) + R(10, -81, 5, 33, sun, 2) + R(-13, -57, 31, 5, "#ffdd7d")
  if (guard) body += P("M-3 -81L6 -70L14 -81Z", white) + P("M12 -68L19 -68L18 -62L15 -59L12 -62Z", sun)
  if (lost || net)
    body += R(-21, -78, 15, 32, sun, 6) + R(-23, -66, 12, 15, orange, 4) + P("M-10 -80Q3 -82 0 -61", sun, 4)
  const head = G(
    0,
    -82,
    turn(
      net ? [-8, -16, -8, 0, -8] : lost ? [-6, 6, -6, -13, -6] : [0, 3, 0, -3, 0],
      2.4,
      R(-3, -10, 12, 14, deep, 4) +
        R(-10, -34, 29, 29, skin, 10) +
        E(18, -17, 4, 3, skin) +
        P("M-8 -11Q-20 -31 -4 -37Q10 -43 18 -32L8 -25H0L-2 -13Z", ink) +
        E(-4, -16, 4, 5, skin) +
        E(13, -20, 1.8, 2.2, ink) +
        P("M10 -25L15 -26", ink, 1.8) +
        (tech
          ? P("M-14 -30Q-13 -48 3 -48Q18 -48 19 -30Z", sun) +
            R(0, -49, 5, 15, orange, 2) +
            R(-16, -32, 41, 6, sun, 3)
          : P("M-13 -29Q-16 -45 4 -44Q17 -44 18 -29Z", cap) +
            R(-9, -32, 36, 5, guard ? ink : sun, 2) +
            (guard ? E(6, -37, 4, 4, sun) : "")),
    ),
  )
  let sleeve = P("M-3 0L2 14", guard ? "#38657e" : "#138c83", 14)
  let arm = net
    ? turn(
        [-9, 8, -9, -17, -9],
        2.4,
        P("M0 0L22 7L39 -29", skin, 9) +
          P("M0 0L15 5", "#15948b", 14) +
          G(41, -36, R(-7, -12, 15, 26, ink, 3) + R(-5, -9, 11, 18, light, 1) + E(0, 11, 1, 1, white), 12) +
          E(37, -27, 5, 5, skin),
      )
    : tech
      ? turn(
          [-7, 5, -7],
          1.2,
          P("M0 0L12 22L45 -1", skin, 9) +
            P("M0 0L7 13", "#148e80", 14) +
            G(45, -1, turn([-19, 28, -19], 1.2, spanner())) +
            E(45, -1, 6, 6, skin),
        )
      : guard
        ? P("M0 0L14 19L35 8L34 -9", skin, 9) +
          P("M0 0L9 12", "#48778b", 14) +
          R(28, -22, 12, 17, skin, 5) +
          P("M29 -10L24 -15", skin, 4)
        : lost
          ? turn(
              [0, -9, 0],
              2.4,
              P("M0 0L-7 -20L8 -37", skin, 9) + P("M0 0L-5 -14", "#15948b", 14) + E(8, -37, 6, 5, skin),
            )
          : turn(
              [0, -12, 0],
              2.4,
              P("M0 0L8 23L31 17", skin, 9) + sleeve + R(22, 14, 5, 10, ink, 2) + E(25, 18, 3, 3, white),
            )
  return G(x, y, legs + G(0, sit ? 32 : 0, bob(1.5, 2.4, back + body + head + G(-5, -73, arm))))
}

function signal() {
  return (
    G(
      262,
      80,
      bob(
        5,
        2.4,
        E(0, 0, 46, 46, white) +
          many(3, (i) => {
            let a = 13 + 9 * i
            return fade(
              [0.28, 0.28, 1, 1, 0.28, 0.28].map((_, j, v) => v[(j + 2 - i) % 6]),
              2.4,
              P("M-" + a + " " + (17 - a) + "Q0 " + (17 - a * 1.84) + " " + a + " " + (17 - a), teal, 6),
            )
          }) +
          E(0, 21, 4, 4, teal) +
          P("M-26 -28L26 27", white, 12) +
          P("M-26 -28L26 27", red, 6),
      ),
    ) +
    G(
      274,
      196,
      R(-36, -13, 72, 10, "#ba6e3a", 3) +
        R(-30, -40, 60, 21, "#eba359", 4) +
        R(-28, -19, 4, 8, ink) +
        R(21, -19, 4, 8, ink) +
        R(-28, -5, 6, 8, ink) +
        R(22, -5, 6, 8, ink),
    ) +
    person(145, 199, "net") +
    pulse(P("M185 61l-3 -9M197 64l6 -7", teal, 3))
  )
}
function kit(x) {
  return G(
    x,
    200,
    R(-12, -29, 24, 13, ink, 4) +
      R(-8, -26, 16, 7, foam, 1) +
      R(-24, -21, 48, 21, red, 4) +
      R(-25, -22, 50, 9, orange, 3) +
      R(-4, -17, 8, 8, white, 2),
  )
}
function rack() {
  return (
    P("M265 180C253 217 171 207 199 177S172 181 165 187", ink, 4) +
    R(200, 52, 100, 144, ink, 8) +
    R(205, 58, 88, 129, "#396373", 6) +
    R(207, 192, 14, 7, ink, 2) +
    R(277, 192, 14, 7, ink, 2) +
    many(4, (i) =>
      G(
        211,
        64 + i * 30,
        R(0, 0, 76, 24, "#eaf4ef", 4) +
          many(4, (j) => R(7 + 5 * j, 7, 3, 10, "#7caaa9", 1)) +
          E(55, 12, 4, 4, teal) +
          fade([1, 0.35, 1], i === 2 ? 0.6 : 1.2, E(67, 12, 4, 4, i === 2 ? red : "#32bb8a")),
      ),
    ) +
    G(
      249,
      50,
      R(-17, -4, 34, 5, ink, 2) +
        R(-11, -19, 22, 15, red, 6) +
        pulse(P("M-21 -13l-6 -4M0 -26v-5M20 -13l6 -4", orange, 4)),
    ) +
    person(157, 199, "tech") +
    kit(111) +
    cone(322, 201, 0.78)
  )
}
function road() {
  return (
    G(
      264,
      195,
      R(-6, -120, 12, 120, blue, 2) +
        turn(
          [-3, 3, -3],
          2.4,
          G(
            0,
            -95,
            P("M-60 -28H32L57 0L32 28H-60Z", ink) +
              P("M-56 -24H30L51 0L30 24H-56Z", sun) +
              L(-16, 9, "404", 29) +
              move(["-4 0", "4 0", "-4 0"], 1.2, P("M17 0H38L29 -9M38 0L29 9", ink, 4)),
          ),
        ),
    ) +
    G(
      256,
      216,
      E(0, 0, 56, 11, "#c6d2bc") +
        P("M-50 0L-30 -8L-8 -5L10 -10L47 -3L32 6L12 4L-13 9L-26 5Z", ink) +
        P("M-8 1H19", "#5d8e92", 3),
    ) +
    G(
      254,
      198,
      R(-35, -40, 7, 40, blue, 2) +
        R(28, -40, 7, 40, blue, 2) +
        R(-43, -36, 86, 18, white, 2) +
        many(5, (i) => G(-43 + i * 17, 0, P("M0 -18L9 -36H17L8 -18Z", orange))) +
        pulse(E(-31, -43, 6, 6, orange) + E(31, -43, 6, 6, orange)),
    ) +
    cone(332, 209, 0.76) +
    cone(187, 205, 0.63) +
    person(139, 199, "lost") +
    bob(6, 1.6, L(171, 62, "?", 35, teal))
  )
}
function gate() {
  return (
    G(
      250,
      198,
      R(-62, -112, 124, 11, teal, 2) +
        R(-62, -15, 124, 9, teal, 2) +
        many(9, (i) => G(-55 + i * 14, 0, R(-3, -120, 6, 110, blue, 3) + P("M-6 -117L0 -127L6 -117Z", ink))) +
        many(2, (i) =>
          G(
            -65 + 130 * i,
            0,
            R(-9, -125, 18, 125, ink, 2) + R(-12, -130, 24, 9, teal, 2) + E(0, -136, 7, 7, sun),
          ),
        ) +
        turn(
          [0, 0, -6, 6, -4, 4, 0, 0, 0, 0, 0, 0, 0],
          2.4,
          G(
            0,
            -60,
            P("M-16 -15V-27A16 16 0 0 1 16 -27V-15", ink, 13) +
              P("M-16 -15V-27A16 16 0 0 1 16 -27V-15", white, 8) +
              R(-28, -18, 56, 44, sun, 7) +
              R(-28, 17, 56, 9, "#e69334", 5) +
              E(0, 0, 7, 7, ink) +
              R(-3, 0, 6, 13, ink, 2),
          ),
        ),
    ) +
    person(137, 199, "guard") +
    pulse(P("M170 97v-9M181 101l7 -7M158 100l-6 -6", red, 3))
  )
}
function gear(x, y, k, c, dir) {
  return G(
    x,
    y,
    turn(
      [0, dir * 90, dir * 180, dir * 270, dir * 360],
      4.8,
      many(8, (i) => G(0, 0, R(-6, -32, 12, 15, c, 2), i * 45)) +
        E(0, 0, 25, 25, c) +
        E(0, 0, 14, 14, ink) +
        E(0, 0, 8, 8, "#b1e2d7"),
    ),
    0,
    k,
  )
}
function machine() {
  return (
    R(193, 104, 118, 89, teal, 8) +
    R(202, 112, 99, 64, ink, 5) +
    R(189, 186, 126, 12, blue, 4) +
    R(253, 80, 28, 29, blue, 3) +
    R(248, 77, 39, 8, ink, 3) +
    many(3, (i) =>
      move(
        ["0 0", "5 -12", "-4 -28", "4 -44"],
        1.6,
        fade([0, 0.9, 0.35, 0], 1.6, E(264 + i * 6, 69 - i * 12, 8 + i * 3, 7 + i * 3, "#82b3b1")),
      ),
    ) +
    gear(233, 144, 1, light, 1) +
    gear(280, 133, 0.74, sun, -1) +
    pulse(P("M199 100l-6 -11M210 95l5 -12M220 101l10 -6", orange, 4)) +
    person(148, 199, "gear") +
    kit(100) +
    cone(333, 199, 0.7)
  )
}
function bus() {
  return (
    move(
      ["-150 0", "-150 0", "0 0", "175 0", "470 0"],
      4.8,
      G(
        0,
        181,
        R(-100, -57, 100, 56, "#1bb698", 8) +
          R(-100, -21, 100, 6, sun) +
          many(4, (i) => R(-95 + i * 24, -51, 19, 25, foam, 3)) +
          E(-80, 0, 9, 9, ink) +
          E(-18, 0, 9, 9, ink),
      ),
    ) +
    R(102, 75, 161, 109, "#a7dbd6", 5) +
    R(113, 84, 139, 70, "#d6f0e8", 3) +
    P("M122 118L147 93M134 121L159 96M208 124L230 102", white, 4) +
    R(97, 67, 8, 132, teal) +
    R(258, 67, 8, 132, teal) +
    R(83, 54, 197, 16, teal, 5) +
    R(91, 69, 181, 5, ink, 2) +
    R(112, 161, 134, 10, "#db8740", 3) +
    R(118, 171, 7, 28, ink) +
    R(229, 171, 7, 28, ink) +
    R(304, 96, 6, 103, ink) +
    R(286, 79, 42, 39, teal, 6) +
    R(295, 85, 24, 23, white, 4) +
    R(298, 89, 18, 9, teal, 2) +
    E(300, 104, 2, 2, teal) +
    E(314, 104, 2, 2, teal) +
    person(157, 172, "wait") +
    G(
      244,
      61,
      E(0, 0, 33, 33, ink) +
        E(0, 0, 28, 28, white) +
        many(12, (i) => G(0, 0, R(-1, -25, 2, 4, teal), 30 * i)) +
        turn([0, 90, 180, 270, 360], 4.8, P("M0 0V-17", red, 3)) +
        P("M0 0L-10 -6", ink, 4) +
        E(0, 0, 3, 3, ink),
    )
  )
}

const scenes = {
  offline: signal,
  unavailable: rack,
  missing: road,
  forbidden: gate,
  broken: machine,
  slow: bus,
}
export function sceneSource(kind, reduced = false) {
  const draw = scenes[kind]
  const index = Object.keys(scenes).indexOf(kind)
  const sky = '<g id="sky" clip-path="url(#cut)">' + bg(index, true) + "</g>"
  const sides = [-1200, -800, -400, 400, 800, 1200].map((x) => '<use href="#sky" x="' + x + '"/>').join("")
  const art =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="199 0 2 240" stroke-linecap="round" stroke-linejoin="round"><defs><clipPath id="cut"><rect width="400" height="240"/></clipPath>' +
    sky +
    "</defs>" +
    sides +
    '<g clip-path="url(#cut)">' +
    bg(index) +
    "</g>" +
    draw() +
    "</svg>"
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(reduced ? art.replace(/<animate[^>]*\/>/g, "") : art)
  )
}
