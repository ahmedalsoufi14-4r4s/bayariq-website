// The short sound for a new order: two soft notes made by the browser (the Web Audio API), so
// there is no sound file to download. Browsers only allow sound after the person has clicked or
// typed on the page, so unlockChime() runs on the first click (OrdersScreen.jsx).

let audio = null

export function unlockChime() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
  } catch {
    // No sound on this browser: the badge and the tab title still show new orders.
  }
}

// Plays the two notes, or does nothing while the browser still blocks sound.
export function playChime() {
  if (audio?.state !== 'running') return
  const start = audio.currentTime
  for (const [index, frequency] of [880, 1320].entries()) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    const at = start + index * 0.18
    tone.frequency.value = frequency
    // A quick rise and a gentle fade, so it does not click.
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(0.2, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.35)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.4)
  }
}
