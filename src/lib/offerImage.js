// The picture of an offer. The panel makes it ready in the browser before it uploads it: cut to
// the shape the shop shows (16 to 9), at most 1280 px wide, saved again as WebP (so every
// trace of the phone's metadata, such as EXIF and the GPS place, is gone), a few dozen KB. The
// database's storage accepts only small WebP or JPEG files (supabase/migrations/
// 20261205170000_offer_images.sql). These are the pure rules; the drawing is src/admin/prepareOfferImage.js.

export const OFFER_IMAGE = {
  width: 1280,
  height: 720,
  // WebP quality: sharp enough for a banner, small enough for a phone's data plan.
  quality: 0.82,
  // What the storage bucket accepts, and what the panel accepts to start from.
  maxUploadBytes: 2 * 1024 * 1024,
  maxPhotoBytes: 25 * 1024 * 1024,
}

// The part of a picture the shop would show: the biggest rectangle of the given shape (width
// divided by height), centred. { sx, sy, sw, sh } in the picture's own pixels.
export function coverCrop(width, height, ratio = 16 / 9) {
  if (width / height > ratio) {
    const sw = Math.round(height * ratio)
    return { sx: Math.round((width - sw) / 2), sy: 0, sw, sh: height }
  }
  const sh = Math.round(width / ratio)
  return { sx: 0, sy: Math.round((height - sh) / 2), sw: width, sh }
}

// The size the picture is drawn at: the target, or smaller when the photo is smaller (a small
// photo is never stretched).
export function targetSize(cropWidth) {
  const width = Math.min(OFFER_IMAGE.width, cropWidth)
  return { width, height: Math.round((width * 9) / 16) }
}

// The folder of the storage bucket an offer's picture goes in: a manager's is their branch's, an
// owner's is "all" (the database lets an owner use any folder and a manager only their own).
export function imageFolder(staff) {
  return staff.role === 'manager' ? staff.branchId : 'all'
}

// "al-mahamid/6f0c….webp": the path of a picture in the bucket. A file name is never reused.
export function makeImagePath(folder, id, extension) {
  return `${folder}/${id}.${extension}`
}

// A picture path as the database accepts it: a folder, then a unique name, then webp or jpg.
export const OFFER_IMAGE_PATH =
  /^[a-z0-9-]+\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/

export function isOfferImagePath(value) {
  return typeof value === 'string' && OFFER_IMAGE_PATH.test(value)
}
