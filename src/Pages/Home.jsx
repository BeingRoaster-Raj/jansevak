import { Link } from "react-router-dom"
import JanIcon from "../components/JanIcon"
import { categories } from "../categories"
import Hero from "../components/home/Hero"
import HeroBackdrop from "../components/home/HeroBackdrop"

import BadgeShowcase from "../components/home/BadgeShowcase"

export default function Home() {
  return (
    <div className="jsv-home">

      <div className="jsv-hero-band">
        <HeroBackdrop />
        <Hero />
      </div>

      <section className="jsv-wrap jsv-categories">
        <h2>Issue categories</h2>
        <div>
          {categories.map(category => (
            <Link key={category} to="/report" state={{ category }}>
              <JanIcon name={category} size={48} />
              {category}
              <JanIcon name="arrow" size={16} />
            </Link>
          ))}
        </div>
      </section>

      {/* How It Works Section */}

      <section
        id="how-it-works"
        className="jsv-wrap jsv-guide"
      >
        <h2>How it works</h2>

        <ol>
          <li>
            <span>01</span>
            <h3>Describe the issue</h3>
            <p>
              Select a category and describe
              the civic problem.
            </p>
          </li>

          <li>
            <span>02</span>
            <h3>Add the location</h3>
            <p>
              Upload a photograph and provide
              the issue location.
            </p>
          </li>

          <li>
            <span>03</span>
            <h3>Submit your report</h3>
            <p>
              Review your details and submit
              your complaint.
            </p>
          </li>
        </ol>

      </section>

      <BadgeShowcase />
    </div>
  )
}
