// The h1 of a page. tabIndex -1 lets the router move focus to it after a link is followed
// (RouterProvider.jsx), so screen readers start reading the new page at its title. It cannot be
// reached with Tab: it is not a control, so it needs no focus outline (outline-none).
function PageTitle({ children, className = '' }) {
  return (
    <h1
      tabIndex={-1}
      className={`text-2xl font-bold outline-none md:text-3xl ${className}`}
    >
      {children}
    </h1>
  )
}

export default PageTitle
