import "./materials.css"

const images = import.meta.glob("../assets/pbr/*.webp", { eager: true, import: "default" })
const models = {
  Garbage: "bin", Road: "cone", Water: "water", "Street Lights": "light",
  Sewage: "drain", Other: "chat", pin: "pin", report: "report",
  rating: "star", login: "lock", badges: "medal-cup", admin: "medal-shield",
}
const paths = {
  "Home": "M3 10 12 3l9 7v10H15v-7H9v7H3Z",
  "Report Issue": "M5 4h14v17H5z M9 4V2h6v2 M9 10h6M9 15h4",
  "Reviews": "M4 4H20Q22 4 22 6V16Q22 18 20 18H9L3 22V6Q3 4 4 4ZM8 9h9M8 13h6",
  "Badges": "M12 2a7 7 0 1 0 .01 0M7 14l-1 8 6-3 6 3-1-8M10 9l1.4 1.5L15 7",
  "About": "M12 2a10 10 0 1 0 .01 0M12 11v5M12 7v.5",
  "user": "M12 3a4 4 0 1 0 .01 0M4 21v-2a8 6 0 0 1 16 0v2",
  "menu": "M3 6H21M3 12H21M3 18H21",
  "LinkedIn": "M4 9v11M4 4v.2M10 20V9m0 5c0-7 10-7 10 0v6",
  "GitHub": "M9 22v-4c-5 1-4-2-6-3m12 7v-4c0-1 0-1-1-2 4-.4 7-2 7-7 0-1.4-.5-2.7-1.5-3.6.3-1 .3-2-.1-3.4-1.5 0-3 .6-4 1.4a17 17 0 0 0-6.8 0C7.6 2.6 6 2 4.6 2c-.4 1.4-.4 2.4-.1 3.4C3.5 6.3 3 7.6 3 9c0 5 3 6.6 7 7-.8.6-1 1-1 2",
  "Portfolio": "M12 2a10 10 0 1 0 .01 0M2 12h20M12 2q-9 10 0 20q9-10 0-20",
  "up": "M12 21V3m-7 7 7-7 7 7",
  close: "M5 5l14 14M19 5 5 19",
  Admin: "M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6",
  "My Issues": "M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  down: "M12 4v16m-7-7 7 7 7-7",
}

export default function JanIcon({ name, size = 40, loading = "lazy" }) {
  const model = models[name] || name
  const src = images["../assets/pbr/" + model + ".webp"]
  if (src) {
    return <img className="jsv-model" src={src} alt="" width={size} height={size}
      loading={loading} decoding="async" />
  }
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
