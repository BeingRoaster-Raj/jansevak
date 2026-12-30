import { Link } from "react-router-dom"
import JanIcon from "../JanIcon"
import street from "../../assets/pbr/neighbourhood.webp"
import "../jansevak.css"

function SceneLighting() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      <defs>
        <filter id="jsv-street-lighting" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
          {/* Cool shadows and warm highlights, keeping the artwork's alpha intact. */}
          <feComponentTransfer result="graded">
            <feFuncR type="table" tableValues="0 .215 .49 .79 1" />
            <feFuncG type="table" tableValues=".018 .25 .52 .77 .99" />
            <feFuncB type="table" tableValues=".042 .28 .51 .74 .955" />
          </feComponentTransfer>
          {/* Extract bright pixels before spreading light at two scales. */}
          <feColorMatrix in="SourceGraphic" type="matrix" values="
            0 0 0 0 0
            0 0 0 0 0
            0 0 0 0 0
            1.28 4.29 .43 0 -4.95" result="highlights" />
          <feComposite in="SourceGraphic" in2="highlights" operator="in" result="bright" />
          <feGaussianBlur in="bright" stdDeviation=".006 .008" result="core" />
          <feGaussianBlur in="bright" stdDeviation=".024 .032" result="halo" />
          <feComposite in="core" in2="halo" operator="arithmetic" k2=".48" k3=".75" />
          <feBlend in2="graded" mode="screen" />
        </filter>
      </defs>
    </svg>
  )
}

// Positions follow the marker base and lamp lenses in the 4:3 artwork.
const emitters = [
  { x: 51, y: 71, spread: 12, count: 12, color: "#37ffda" },
  { x: 29, y: 40, spread: 4, count: 4, color: "#ffbd46" },
  { x: 64, y: 49, spread: 4, count: 4, color: "#ffbd46" },
  { x: 83, y: 53, spread: 4, count: 4, color: "#ffbd46" },
]

function LightParticles() {
  return (
    <div className="jsv-particles" aria-hidden="true">
      {emitters.map(({ x, y, spread, count, color }) => (
        <div key={x} style={{ left: x + "%", top: y + "%", color }}>
          {Array.from({ length: count }, (_, i) => {
            const life = 2.6 + ((x + i * 7) % 11) / 5
            const phase = ((i * 5) % count) / count
            return (
              <span key={i} style={{
                "--dx": ((i + .5) / count - .5) * spread + "cqw",
                "--drift": (i % 2 ? 1 : -1) * (1 + i % 3) + "cqw",
                "--rise": -(5 + (x + i * 3) % 7) + "cqw",
                "--size": (.45 + (i % 3) * .18) + "cqw",
                animationDuration: life + "s",
                animationDelay: -phase * life + "s",
              }} />
            )
          })}
        </div>
      ))}
    </div>
  )
}

export default function Hero() {
  return (
    <section
      className="jsv-wrap jsv-hero"
      aria-labelledby="jsv-title"
    >

      {/* Left Section */}

      <div className="jsv-copy">

        {/* Small Heading */}

        <div className="jsv-kicker">
          <JanIcon name="pin" size={17} />
          Neighbourhood reporting
        </div>

        {/* Main Heading */}

        <h1 id="jsv-title">
          See an issue?
          <br />
          <span>Report it here.</span>
        </h1>

        {/* Description */}

        <p>
          From potholes to overflowing bins, share
          what needs fixing in your neighbourhood.
          Add a location and a photo to help others
          find the problem.
        </p>

        {/* Action Buttons */}

        <div className="jsv-buttons">

          <Link
            to="/report"
            className="jsv-primary"
          >
            Report an issue
            <JanIcon name="arrow" size={20} />
          </Link>

          <a
            href="#how-it-works"
            className="jsv-secondary"
          >
            How it works
            <JanIcon name="down" size={17} />
          </a>

        </div>

      </div>

      {/* Right Section - Illustration */}

      <div className="jsv-scene">
        <SceneLighting />
        <img
          src={street}
          alt="A location marker on a neighbourhood street with homes and an auto-rickshaw"
          className="jsv-art" width="1280" height="960"
          fetchPriority="high" decoding="async"
        />
        <LightParticles />
      </div>

    </section>
  )
}
