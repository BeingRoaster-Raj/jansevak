import { Recovery } from "../recovery/Recovery"
import { failureKind } from "../recovery/failure"
import { useEffect, useRef, useState } from "react"
import { categories } from "../categories"
import JanIcon from "./JanIcon"
import "./report.css"

function PhotoPreview({ file }) {
  const [url, setUrl] = useState("")
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return url && <img src={url} alt="Selected issue photo" className="jsv-preview" />
}

export default function ReportForm({ category, onSubmit }) {
  const [photo, setPhoto] = useState(null)
  const camera = useRef(null)
  const tagRequest = useRef(0)
  const [photoTag, setPhotoTag] = useState("")
  const [tagging, setTagging] = useState(false)
  const [photoError, setPhotoError] = useState("")
  const [location, setLocation] = useState("")
  const [locating, setLocating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [interrupted, setInterrupted] = useState(null)
  const [success, setSuccess] = useState(false)

  function clearTag() {
    tagRequest.current++
    setPhotoTag("")
    setTagging(false)
  }

  function tagPhoto() {
    const requestId = ++tagRequest.current
    function unavailable() {
      if (requestId !== tagRequest.current) return
      setTagging(false)
      setPhotoError("Location unavailable. Your photo is attached without a geotag.")
    }
    if (!navigator.geolocation) return unavailable()
    setTagging(true)
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (requestId !== tagRequest.current) return
        setPhotoTag(coords.latitude.toFixed(4) + "," + coords.longitude.toFixed(4))
        setTagging(false)
      }, unavailable, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 })
    } catch {
      unavailable()
    }
  }

  function choosePhoto(event) {
    const input = event.target
    const file = input.files[0]
    if (!file) return
    clearTag()
    if (input === camera.current) input.form.elements.namedItem("issue-photo").value = ""
    setPhotoError("")
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        !/\.(jpe?g|png|webp)$/i.test(file.name) || !file.size || file.size > 5 * 1024 * 1024)) {
      input.value = ""
      setPhoto(null)
      setPhotoError("Photo not attached. Choose a JPEG, PNG or WebP up to 5 MB.")
      return
    }
    setPhoto(file)
    if (input === camera.current) {
      input.value = ""
      tagPhoto()
    }
  }

  function locate() {
    setError("")
    if (!navigator.geolocation) return setError("Enter the address manually. Location access is unavailable.")
    setLocating(true)
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const latitude = coords.latitude.toFixed(4)
      const longitude = coords.longitude.toFixed(4)
      const fallback = latitude + ", " + longitude
      try {
        const url = new URL("https://nominatim.openstreetmap.org/reverse")
        url.search = new URLSearchParams({ lat: latitude, lon: longitude, format: "json" })
        const response = await fetch(url, { referrerPolicy: "origin", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10000) })
        if (!response.ok) throw new Error()
        setLocation((await response.json()).display_name || fallback)
      } catch {
        setLocation(fallback)
      } finally {
        setLocating(false)
      }
    }, () => {
      setLocating(false)
      setError("Could not find your location. Enter a street or landmark instead.")
    }, { timeout: 12000 })
  }

  async function submit(event) {
    event.preventDefault()
    if (saving || locating || tagging) return
    const form = event.currentTarget
    const data = new FormData(form)
    for (const key of ["title", "description", "location"]) {
      const value = data.get(key).trim()
      if (!value) {
        form.elements.namedItem(key).focus()
        return setError("Fill in the highlighted field with more than spaces.")
      }
      data.set(key, value)
    }
    if (photo) data.set("photo", photo)
    if (photo && photoTag) data.set("photoTag", photoTag)
    setSaving(true)
    setError("")
    try {
      await onSubmit(data)
      form.reset()
      clearTag()
      setPhoto(null)
      setPhotoError("")
      setLocation("")
      setSuccess(true)
    } catch (err) {
      const kind = failureKind(err)
      if (kind && navigator.onLine) setInterrupted(kind)
      setError(err.userMessage || "We couldn’t confirm submission. Your details are still here. Check My Issues before retrying.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="jsv-report" onSubmit={submit} onChange={() => setSuccess(false)}>
      {interrupted && <Recovery kind={interrupted}
        message="We couldn’t confirm submission. Your report is still in this form. Check My Issues before retrying."
        retry={() => setInterrupted(null)} retryLabel="Return to report" hideHome />}
      <h1><JanIcon name="report" />Report an <span>issue</span></h1>
      <p>Other signed-in residents can see the title, category and status. Keep personal details out of the title. Only you and admins can see the description, location and optional photo.</p>
      <fieldset disabled={saving} className="jsv-panels">
        <section>
          <h2><span>01</span> Issue details</h2>
          <fieldset>
            <legend>Category</legend>
            <div className="jsv-options">
              {categories.map(item => (
                <label key={item}>
                  <input type="radio" name="category" value={item} required
                    defaultChecked={item === category} className="sr-only" />
                  <JanIcon name={item} size={36} />{item}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="issue-title">Issue title</label>
          <input id="issue-title" name="title" maxLength={160} required placeholder="Broken street light near the park" />
          <label htmlFor="issue-description">Description</label>
          <textarea id="issue-description" name="description" maxLength={4000} required rows={4}
            placeholder="What happened? How long has it been a problem?" />
        </section>
        <section>
          <h2><span>02</span> Location &amp; photo</h2>
          <label htmlFor="issue-location">Street or landmark</label>
          <textarea id="issue-location" name="location" maxLength={500} rows={2} required
            readOnly={locating} value={location} onChange={e => setLocation(e.target.value)}
            placeholder="Street, neighbourhood and city" />
          <button className="jsv-locate" type="button" onClick={locate} disabled={locating}>
            <JanIcon name="pin" size={18} />{locating ? "Finding location..." : "Use my location"}
          </button>
          <p>Check the address before submitting. Only you and admins can see it.</p>
          <p>Use my location shares rounded coordinates with OpenStreetMap to find an address. You can enter it manually instead.</p>
          <label htmlFor="issue-photo">Photo (optional)</label>
          <div className="jsv-upload">
            {photo && <PhotoPreview file={photo} />}
            <input hidden ref={camera} type="file" capture="environment"
              accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} />
            <button type="button" className="jsv-capture" onClick={() => camera.current.click()}
              aria-describedby="tag-guidance"><JanIcon name="pin" size={18} />Take photo with location</button>
            <p id="tag-guidance">This adds your current device location after capture. Only you and admins can see it. Choose a file below to skip geotagging.</p>
            <div role="status">
              {tagging && <p>Finding photo location…</p>}
              {photoTag && <p><strong>Photo location</strong> {photoTag.replace(",", ", ")}</p>}
            </div>
            {(tagging || photoTag) && <button type="button" onClick={clearTag}>
              {tagging ? "Cancel location" : "Remove geotag"}
            </button>}
            <input id="issue-photo" type="file" accept="image/jpeg,image/png,image/webp"
              aria-describedby="photo-guidance" onChange={choosePhoto} />
            {photo && <button type="button" onClick={e => {
              e.currentTarget.form.elements.namedItem("issue-photo").value = ""
              clearTag()
              setPhotoError("")
              setPhoto(null)
            }}>Remove photo</button>}
          </div>
          <p id="photo-guidance">JPEG, PNG or WebP up to 5 MB and 40 megapixels. Avoid faces and personal details.</p>
          {photoError && <p role="alert">{photoError}</p>}
        </section>
      </fieldset>
      <div className="jsv-send">
        <div role="status">{error || (success && "Report submitted. Status: Initiated. Track updates in My Issues.")}</div>
        <button className="jsv-login" disabled={saving || locating || tagging}>
          {saving ? "Submitting..." : "Submit report"} <JanIcon name="arrow" size={19} />
        </button>
      </div>
    </form>
  )
}
