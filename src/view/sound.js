// The beep of a bedside monitor, once for each QRS. Off until asked for.

export class Sound {
  on = false;

  toggle() {
    this.on = !this.on;
    if (this.on) {
      this.audio ??= new AudioContext();
      this.audio.resume();
    }
    return this.on;
  }

  beep() {
    if (!this.on) return;
    const now = this.audio.currentTime;
    const tone = this.audio.createOscillator();
    const gain = this.audio.createGain();
    tone.type = 'sine';
    tone.frequency.value = 740;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.008);
    gain.gain.setValueAtTime(0.06, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    tone.connect(gain).connect(this.audio.destination);
    tone.start(now);
    tone.stop(now + 0.13);
  }
}
