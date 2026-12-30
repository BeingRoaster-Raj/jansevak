import { profiles } from "../profiles"
import portrait from "../assets/raj-anand.webp"
import { useState } from "react"
import { Link } from "react-router-dom"
import JanIcon from "../components/JanIcon"
import neighbourhood from "../assets/pbr/neighbourhood.webp"
import "../components/about.css"

const features = [
  { to: "/report", title: "Report an issue", icon: "report",
    text: "Describe the problem, enter a nearby landmark or use GPS, and add a photo if it helps." },
  { to: "/reviews", title: "Read reviews", icon: "Other",
    text: "See how JanSevak works for other residents and share what could be better." },
  { to: "/badges", title: "Explore badges", icon: "badges",
    text: "Track your reports and see which of the six badges you can earn next." },
]

const milestones = [
  ["2025", "The idea", "JanSevak began with a question. How can residents show exactly where a street needs attention?"],
  ["2025", "Designing the report form", "I designed the report form around two questions. What happened? Where did it happen? Residents can also add a photo to show the problem."],
  ["2026", "Beta launch", "The first version brought issue reporting, community reviews and badges together."],
  ["Planned", "Municipal connections", "I plan to connect residents with municipal bodies across India."],
]


const details = ["Location", "Duration", "Impact"]

function ReportExample() {
  const [selected, setSelected] = useState([])
  const has = detail => selected.includes(detail)
  return (
    <section className="about-example">
      <div>
        <h2>What makes a useful report?</h2>
        <p>Choose details to add to this example. Watch how the report changes.</p>
        <div className="example-options">
          {details.map(detail => (
            <button key={detail} aria-pressed={has(detail)}
              onClick={() => setSelected(current => current.includes(detail)
                ? current.filter(item => item !== detail)
                : [...current, detail])}>
              <span aria-hidden="true">{has(detail) ? "\u2713" : "+"}</span> {detail}
            </button>
          ))}
        </div>
      </div>
      <div className="example-preview">
        <strong>Sample report</strong>
        <p aria-live="polite" aria-atomic="true">
          A street light{has("Location") && <mark> opposite the main gate of City Park</mark>} is out.
          {has("Duration") && <mark> It stopped working three nights ago.</mark>}
          {has("Impact") && <mark> People crossing the road are hard to see after dark.</mark>}
        </p>
        {selected.length === details.length
          ? <Link to="/report">Write your own report <JanIcon name="arrow" size={17} /></Link>
          : <small>{selected.length} of {details.length} details added</small>}
      </div>
    </section>
  )
}

export default function About() {
  return (
    <div className="jsv-home about-page">
      <div className="jsv-wrap">
        <header className="about-intro">
          <div>
            <h1>About <span>JanSevak</span></h1>
            <p>A broken street light is easier to find when someone names the crossing. JanSevak helps residents put local problems on record with a description, a location and an optional photo.</p>
            <div className="jsv-buttons">
              <Link className="jsv-primary" to="/report">Report an issue <JanIcon name="arrow" size={18} /></Link>
              <a className="jsv-secondary" href="#our-story">Our story <JanIcon name="down" size={17} /></a>
            </div>
          </div>
          <img src={neighbourhood} width="1280" height="960" decoding="async"
            alt="A miniature neighbourhood with a location marker" />
        </header>

        <section>
          <h2>What you can do</h2>
          <div className="about-features">
            {features.map(({ to, title, text, icon }) => (
              <Link key={to} to={to}>
                <JanIcon name={icon} size={52} />
                <h3>{title}<JanIcon name="arrow" size={18} /></h3>
                <p>{text}</p>
              </Link>
            ))}
          </div>
        </section>

        <div className="about-story" id="our-story">
          <section>
            <h2>Our story</h2>
            <ol>
              {milestones.map(([year, title, text]) => (
                <li key={title}>
                  <span>{year}</span>
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ol>
          </section>
          <section className="about-team">
            <h2>Meet the developer</h2>
            <ul>
              <li>
                <span className="about-avatar" aria-hidden="true">
                  RA
                  <img src={portrait} alt="" width="400" height="400" loading="lazy" decoding="async"
                    onError={event => { event.currentTarget.hidden = true }} />
                </span>
                Raj Anand
              </li>
            </ul>
            <p>Hi, I’m Raj Anand. I’m pursuing a B.Tech in Electronics and Instrumentation Engineering at the National Institute of Technology Agartala.</p>
            <p>I built JanSevak around a simple question. If you spot a leaking pipe on your walk home, how easy is it to tell someone exactly where it is? My goal is to make reporting it as simple as pointing it out to a neighbour.</p>
            <div className="about-profiles">
              {profiles.map(([label, url]) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                  {label} <JanIcon name="arrow" size={16} />
                </a>
              ))}
            </div>
          </section>
        </div>
        <ReportExample />
      </div>
    </div>
  )
}
