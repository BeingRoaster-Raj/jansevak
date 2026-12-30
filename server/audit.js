import { createHash } from "node:crypto"

function reference(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 24)
}

// Only stable event metadata goes to the hosting platform's restricted log sink.
// Never include the request URL, credentials, headers, profile data or free text.
export function audit(event) {
  return (req, res, next) => {
    const target = req.params?.id ?? req.params?.email ?? req.body?.email
    res.once("finish", () => {
      const record = {
        time: new Date().toISOString(), event, status: res.statusCode,
        actor: reference(req.userId),
        ...(typeof target === "string" && { target: reference(target.toLowerCase()) }),
      }
      const emit = req.app.locals.auditSink ?? console.info
      emit(JSON.stringify(record))
    })
    next()
  }
}
