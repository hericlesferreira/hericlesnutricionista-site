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

const gallery = document.querySelector('.patient-gallery')
const previous = document.querySelector('[data-gallery-prev]')
const next = document.querySelector('[data-gallery-next]')
const galleryPosition = document.querySelector('.gallery-position')
if (gallery && previous && next && galleryPosition) {
  const photos = [...gallery.querySelectorAll('.patient-photo')]
  const positions = () => photos.map(photo => photo.offsetLeft - photos[0].offsetLeft)
  function currentPhoto() {
    const x = gallery.scrollLeft
    return positions().reduce((best, pos, i, all) => Math.abs(pos - x) < Math.abs(all[best] - x) ? i : best, 0)
  }
  function updateGallery() {
    const index = currentPhoto()
    previous.disabled = gallery.scrollLeft <= 1
    next.disabled = gallery.scrollLeft >= gallery.scrollWidth - gallery.clientWidth - 2
    galleryPosition.textContent = `${next.disabled ? photos.length : index + 1} de ${photos.length}`
  }
  function navigateGallery(delta) {
    const index = Math.max(0, Math.min(photos.length - 1, currentPhoto() + delta))
    gallery.scrollTo({ left: positions()[index], behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  previous.addEventListener('click', () => navigateGallery(-1))
  next.addEventListener('click', () => navigateGallery(1))
  gallery.addEventListener('scroll', updateGallery, { passive: true })
  window.addEventListener('resize', updateGallery)
  updateGallery()
}
