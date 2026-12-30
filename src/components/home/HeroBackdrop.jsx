import "./HeroBackdrop.css"

// Keep the skyline stable across renders and lower it behind the buttons.
const buildings = []
for (let i = 0, x = -10; x < 1440; i++) {
  const width = 29 + ((i * 17) % 41)
  const height = (65 + ((i * 61) % 112)) * (x > 100 && x < 610 ? 0.56 : 1)
  buildings.push({ x, width, height })
  x += width + 5
}

export default function HeroBackdrop() {
  return (
    <div className="jsv-sky" aria-hidden="true">
      <svg className="map" viewBox="0 0 1440 620" preserveAspectRatio="none">
        <defs>
          <pattern
            id="jsv-grid"
            width="285"
            height="189"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-26)"
          >
            <path
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              opacity=".52"
              d="M0 0H285V189H0ZM0 64H185V0M0 117H285M90 0V189M211 117V189M232 0V117M146 64V117M36 117V189"
            />
            <path
              d="M5 5H84V58H5Z M217 123H279V183H217Z"
              fill="#62bb9b"
              opacity=".07"
            />
          </pattern>
          <g id="jsv-mapPin" fill="#279d8b">
            <circle r="20" fill="#fff" opacity=".68" />
            <path d="M0 14Q-11 1-11-5a11 11 0 1 1 22 0Q11 1 0 14" />
            <circle cy="-5" r="4" fill="#f4fff9" />
          </g>
        </defs>
        <rect width="1440" height="620" fill="url(#jsv-grid)" />
        <path
          d="M-40 474L151 379Q186 360 168 320L32 81Q18 52 51 34L190 -40M598 -20L733 204Q746 232 788 212L1062 79Q1100 60 1145 86L1410 247Q1447 271 1490 246M1260 -45L1407 271Q1422 308 1376 330L1190 423"
          fill="none"
          stroke="white"
          strokeWidth="8"
          opacity=".52"
        />
        <path
          d="M-30 235Q87 179 57 124T141 -16M650 406C515 355 564 247 677 209S804 75 680 43S630 -12 622 -36M1130 -54C1126 73 1342 27 1364 151S1289 254 1466 348"
          fill="none"
          stroke="#258e85"
          opacity=".42"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeDasharray="4 8"
        />
        <g opacity=".62">
          <use href="#jsv-mapPin" x="1364" y="151" />
          <use href="#jsv-mapPin" x="677" y="209" />
          <use href="#jsv-mapPin" x="57" y="124" />
        </g>
      </svg>
      <svg className="town" viewBox="0 0 1440 290" preserveAspectRatio="none">
        <defs>
          <pattern
            id="jsv-windows"
            width="13"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <rect width="6" height="10" fill="#fff" opacity=".45" />
          </pattern>
        </defs>

        <g className="skyline">
          {buildings.map(({ x, width, height }) => (
            <g
              key={x}
              opacity=".32"
              transform={"translate(" + x + " " + (253 - height) + ")"}
            >
              <rect width={width} height={height} fill="#69b6b0" />
              <rect x="6" y="-7" width={width - 13} height="8" fill="#69b6b0" />
              <rect width={width} height={height} fill="url(#jsv-windows)" />
            </g>
          ))}
        </g>
        <path
          d="M0 185Q180 125 397 210T875 170T1440 140V300H0Z"
          fill="#6ebfac"
          opacity=".35"
        />
        <path
          d="M0 216Q130 175 370 230T880 207T1440 176V300H0Z"
          fill="#54ad99"
          opacity=".32"
        />
      </svg>
      <svg className="grain">
        <filter id="jsv-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".73"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#jsv-grain)" />
      </svg>
      <svg className="wave" viewBox="0 0 1440 100" preserveAspectRatio="none">
        <path d="M0 26Q310 107 710 56T1440 34V100H0Z" fill="#ffffff82" />
        <path d="M0 40Q310 118 710 69T1440 50V100H0Z" fill="white" />
      </svg>
      {Array.from({ length: 37 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 101) + "%",
            top: ((i * 57) % 91) + "%",
            width: 2 + (i % 5),
            height: 2 + (i % 5),
            animationDelay: -i * 0.8 + "s",
          }}
        />
      ))}
    </div>
  )
}
