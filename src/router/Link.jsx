import { useRouter } from './RouterContext.js'

// A link to another page of the site, like <Link to="#/cart">. It is a normal <a>, so it can
// be opened in a new tab, but a plain click goes through navigate(), which remembers where the
// page was scrolled and moves focus to the new page's title (RouterProvider.jsx).
function Link({ to, onClick, children, ...props }) {
  const { navigate } = useRouter()

  function handleClick(event) {
    onClick?.(event)
    // Ctrl, Cmd, Shift or the middle button open the link elsewhere: the browser does that.
    const opensElsewhere =
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    if (event.defaultPrevented || opensElsewhere) return
    event.preventDefault()
    navigate(to)
  }

  return (
    <a href={to} onClick={handleClick} {...props}>
      {children}
    </a>
  )
}

export default Link
