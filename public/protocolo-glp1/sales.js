const sticky = document.querySelector('.mobile-purchase')
const mobile = window.matchMedia('(max-width: 767px)')
let stickyFrame = 0
function syncSticky() {
  stickyFrame = 0
  const show = mobile.matches && window.scrollY >= window.innerHeight
  sticky.hidden = !show
  document.body.classList.toggle('has-sticky', show)
}
function scheduleSticky() {
  if (!stickyFrame) stickyFrame = window.requestAnimationFrame(syncSticky)
}
window.addEventListener('scroll', scheduleSticky, { passive: true })
window.addEventListener('resize', scheduleSticky, { passive: true })
mobile.addEventListener('change', scheduleSticky)
syncSticky()
