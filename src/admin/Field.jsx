// A labelled box: the label above, the box (children), and a short hint below. The box must have
// the id, and set aria-describedby={`${id}-hint`} when there is a hint.
function Field({ id, label, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export default Field
