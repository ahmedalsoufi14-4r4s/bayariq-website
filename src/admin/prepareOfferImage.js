// Makes a photo from the phone ready to be an offer's picture, in the browser, before it is
// uploaded (the rules are in src/lib/offerImage.js): cut to 16 to 9, at most 1280 px wide, drawn on
// white and saved again as WebP (or JPEG on a browser that cannot save WebP).
// Drawing it again is what removes the phone's metadata: the EXIF data and the GPS place are
// never copied onto a canvas, so nothing of them reaches the file that is uploaded.
import { OFFER_IMAGE, coverCrop, targetSize } from '../lib/offerImage.js'

// Why a photo could not be used, as a code the panel has a sentence for.
export class ImageProblem extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

// Reads the photo as it should be seen: a phone held upright stores the picture sideways and
// notes it in the EXIF; 'from-image' turns it the right way up.
async function readPicture(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    try {
      return await createImageBitmap(file)
    } catch {
      throw new ImageProblem('image_unreadable')
    }
  }
}

// Gives { blob, extension } ("webp" or "jpg"), or throws an ImageProblem.
export async function prepareOfferImage(file) {
  if (!file.type.startsWith('image/'))
    throw new ImageProblem('image_not_a_picture')
  if (file.size > OFFER_IMAGE.maxPhotoBytes)
    throw new ImageProblem('image_too_big')

  const picture = await readPicture(file)
  const { sx, sy, sw, sh } = coverCrop(picture.width, picture.height)
  const { width, height } = targetSize(sw)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  // A picture with see-through parts (a PNG) gets a white background, like the shop's pages.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(picture, sx, sy, sw, sh, 0, 0, width, height)
  picture.close?.()

  let blob = await canvasToBlob(canvas, 'image/webp', OFFER_IMAGE.quality)
  // Some browsers cannot save WebP and quietly give another format.
  if (blob?.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.85)
  }
  if (!blob) throw new ImageProblem('image_unreadable')
  if (blob.size > OFFER_IMAGE.maxUploadBytes)
    throw new ImageProblem('image_too_big')
  return { blob, extension: blob.type === 'image/webp' ? 'webp' : 'jpg' }
}
