import { Link } from "react-router-dom"
import Brand from "./Brand"
import JanIcon from "./JanIcon"
import skyline from "../assets/footer-city.svg"
import { profiles } from "../profiles"

export default function Footer() {
  return (
    <footer className="jsv-footer">
      <img className="jsv-city" src={skyline} alt="" loading="lazy" decoding="async" />
      <div className="jsv-ocean">
        <div className="jsv-wrap">
          <div className="jsv-cols">
            <div className="jsv-intro">
              <Brand />
              <p>
                Report local issues, follow progress and help improve your
                neighbourhood.
              </p>
            </div>
            <nav aria-label="Explore">
              <h3>Explore</h3>
              <Link to="/">Home</Link>
              <Link to="/reviews">Reviews</Link>
              <Link to="/badges">Badges</Link>
            </nav>
            <nav aria-label="Get involved">
              <h3>Get involved</h3>
              <Link to="/report">Report an issue</Link>
              <Link to="/#how-it-works">How it works</Link>
              <Link to="/about">About JanSevak</Link>
            </nav>
            <div className="jsv-creator">
              <h3>Developed by</h3>
              <strong>Raj Anand</strong>
              <div className="jsv-social">
                {profiles.map(([label, url]) => (
                  <a
                    key={label}
                    href={url}
                    aria-label={label}
                    title={label}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <JanIcon name={label} size={18} />
                  </a>
                ))}
              </div>
            </div>
          </div>
          <div className="jsv-meta">
            <span>
              © {new Date().getFullYear()} JanSevak. All rights reserved.
            </span>
            <a href="#page-top">
              Back to top <JanIcon name="up" size={18} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
