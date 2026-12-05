import { AudioConfig } from '../types/editor';

export function computeWaveform(buffer: AudioBuffer, targetBars = 120): number[] {
  const channel = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(channel.length / targetBars));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < targetBars; i++) {
    const start = i * step;
    let peak = 0;
    for (let j = 0; j < step && start + j < channel.length; j++) {
      const v = Math.abs(channel[start + j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }
  return peaks.map((p) => Math.min(1, p / maxPeak));
}

export function detectAutoBeats(buffer: AudioBuffer): number[] {
  const sampleRate = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const windowSize = Math.floor(sampleRate * 0.03); // 30ms energy window
  const energies: number[] = [];

  for (let i = 0; i < data.length; i += windowSize) {
    let sum = 0;
    const end = Math.min(data.length, i + windowSize);
    for (let j = i; j < end; j++) {
      sum += data[j] * data[j];
    }
    energies.push(Math.sqrt(sum / Math.max(1, end - i)));
  }

  const beats: number[] = [];
  const historyLen = 24;
  let lastBeatTime = -1;

  for (let i = 1; i < energies.length; i++) {
    const startHist = Math.max(0, i - historyLen);
    let avg = 0;
    for (let h = startHist; h < i; h++) avg += energies[h];
    avg /= Math.max(1, i - startHist);

    const flux = energies[i] - energies[i - 1];
    const threshold = avg * 1.48 + 0.03;
    const time = (i * windowSize) / sampleRate;

    if (energies[i] > threshold && flux > 0.015 && time - lastBeatTime >= 0.24) {
      beats.push(Number(time.toFixed(2)));
      lastBeatTime = time;
    }
  }

  // Fallback rhythmic markers if track is ultra-flat ambient
  if (beats.length === 0 && buffer.duration > 1) {
    for (let t = 0.5; t < buffer.duration; t += 0.5) {
      beats.push(Number(t.toFixed(2)));
    }
  }
  return beats;
}

/**
 * Aligns two audio buffers by comparing their primary beat peak timestamps
 * and returning a fine sync offset in seconds (-4 to +4s).
 */
export function computeBestAudioSyncOffset(
  referenceBuffer: AudioBuffer,
  targetBuffer: AudioBuffer
): number {
  const refBeats = detectAutoBeats(referenceBuffer);
  const tgtBeats = detectAutoBeats(targetBuffer);
  if (refBeats.length === 0 || tgtBeats.length === 0) return 0;
  const diff = refBeats[0] - tgtBeats[0];
  return Number(Math.max(-4, Math.min(4, diff)).toFixed(2));
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function extractAudioFromBlob(blob: Blob): Promise<{
  wavBlob: Blob;
  audioBuffer: AudioBuffer;
  duration: number;
  waveform: number[];
  beats: number[];
}> {
  const ctx = new AudioContext();
  try {
    const arr = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arr);
    const wavBlob = encodeAudioBufferToWav(audioBuffer);
    const waveform = computeWaveform(audioBuffer);
    const beats = detectAutoBeats(audioBuffer);
    return {
      wavBlob,
      audioBuffer,
      duration: audioBuffer.duration,
      waveform,
      beats,
    };
  } finally {
    await ctx.close();
  }
}

export async function synthesizeSfxWav(sfxId: string): Promise<{
  wavBlob: Blob;
  duration: number;
  waveform: number[];
  beats: number[];
}> {
  const sampleRate = 44100;
  const durations: Record<string, number> = {
    whoosh: 0.65,
    'bass-drop': 1.4,
    hit: 0.45,
    pop: 0.25,
    glitch: 0.55,
    riser: 1.8,
    click: 0.15,
    snap: 0.3,
  };
  const duration = durations[sfxId] ?? 0.6;
  const offline = new OfflineAudioContext(2, Math.floor(sampleRate * duration), sampleRate);

  const createNoiseBuffer = () => {
    const buf = offline.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  };

  if (sfxId === 'whoosh') {
    const src = offline.createBufferSource();
    src.buffer = createNoiseBuffer();
    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.5;
    filter.frequency.setValueAtTime(160, 0);
    filter.frequency.exponentialRampToValueAtTime(2800, duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, duration);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.01, 0);
    gain.gain.linearRampToValueAtTime(0.85, duration * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    src.connect(filter).connect(gain).connect(offline.destination);
    src.start(0);
  } else if (sfxId === 'bass-drop') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, 0);
    osc.frequency.exponentialRampToValueAtTime(36, duration * 0.75);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.95, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (sfxId === 'hit') {
    const osc = offline.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, 0);
    osc.frequency.exponentialRampToValueAtTime(42, 0.25);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(1.0, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (sfxId === 'pop') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, 0);
    osc.frequency.exponentialRampToValueAtTime(920, 0.08);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.8, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (sfxId === 'glitch') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    for (let i = 0; i < 10; i++) {
      osc.frequency.setValueAtTime(140 + Math.random() * 1400, (i / 10) * duration);
    }
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.55, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(offline.destination);
    osc.start(0);
  } else if (sfxId === 'riser') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, 0);
    osc.frequency.exponentialRampToValueAtTime(1400, duration);
    const filter = offline.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, 0);
    filter.frequency.exponentialRampToValueAtTime(6000, duration);
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.05, 0);
    gain.gain.linearRampToValueAtTime(0.7, duration * 0.9);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(filter).connect(gain).connect(offline.destination);
    osc.start(0);
  } else {
    // click or snap
    const src = offline.createBufferSource();
    src.buffer = createNoiseBuffer();
    const filter = offline.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = sfxId === 'click' ? 2400 : 1200;
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.9, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    src.connect(filter).connect(gain).connect(offline.destination);
    src.start(0);
  }

  const rendered = await offline.startRendering();
  return {
    wavBlob: encodeAudioBufferToWav(rendered),
    duration,
    waveform: computeWaveform(rendered, 64),
    beats: [0.05],
  };
}

function makeDistortionCurve(amount: number) {
  const nSamples = 44100;
  const curve = new Float32Array(nSamples);
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; ++i) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class AudioPlaybackController {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private activeSources: { stop: () => void }[] = [];
  private mediaStreamDest: MediaStreamAudioDestinationNode | null = null;

  ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  enableExportStream(): MediaStream {
    const ctx = this.ensureContext();
    if (!this.mediaStreamDest) {
      this.mediaStreamDest = ctx.createMediaStreamDestination();
      this.analyser?.connect(this.mediaStreamDest);
    }
    return this.mediaStreamDest.stream;
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  stopAll() {
    for (const s of this.activeSources) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources = [];
  }

  scheduleBuffer(
    buffer: AudioBuffer,
    offsetSeconds: number,
    durationSeconds: number,
    clipRate: number,
    audioCfg: AudioConfig,
    delaySeconds = 0
  ) {
    if (audioCfg.muted || audioCfg.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    let playbackRate = Math.max(0.25, Math.min(4, clipRate));
    if (audioCfg.voiceEffect === 'deep') playbackRate *= 0.76;
    if (audioCfg.voiceEffect === 'chipmunk') playbackRate *= 1.42;
    src.playbackRate.value = playbackRate;

    let head: AudioNode = src;

    // Noise Reducer chain with configurable threshold
    if (audioCfg.noiseReducer) {
      const thr = audioCfg.noiseThreshold ?? 60;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 95 + thr * 1.1;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 9200 - thr * 32;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18 - thr * 0.25;
      comp.ratio.value = 4 + thr * 0.08;
      head.connect(hp);
      hp.connect(lp);
      lp.connect(comp);
      head = comp;
    }

    // Voice & Studio Audio Effects
    if (audioCfg.voiceEffect === 'megaphone') {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 1.6;
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(35);
      head.connect(bp);
      bp.connect(shaper);
      head = shaper;
    } else if (audioCfg.voiceEffect === 'robot') {
      const modGain = ctx.createGain();
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 48;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.55;
      osc.connect(oscGain).connect(modGain.gain);
      osc.start(ctx.currentTime + delaySeconds);
      osc.stop(ctx.currentTime + delaySeconds + durationSeconds + 0.1);
      head.connect(modGain);
      head = modGain;
    } else if (audioCfg.voiceEffect === 'echo') {
      const delay = ctx.createDelay();
      delay.delayTime.value = 0.24;
      const fb = ctx.createGain();
      fb.gain.value = 0.38;
      const mix = ctx.createGain();
      head.connect(mix);
      head.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(mix);
      head = mix;
    } else if (audioCfg.voiceEffect === 'reverb') {
      const d1 = ctx.createDelay();
      d1.delayTime.value = 0.045;
      const d2 = ctx.createDelay();
      d2.delayTime.value = 0.095;
      const fb = ctx.createGain();
      fb.gain.value = 0.34;
      const wet = ctx.createGain();
      wet.gain.value = 0.55;
      const mix = ctx.createGain();
      head.connect(mix);
      head.connect(d1);
      d1.connect(d2);
      d2.connect(fb);
      fb.connect(d1);
      d1.connect(wet);
      d2.connect(wet);
      wet.connect(mix);
      head = mix;
    } else if (audioCfg.voiceEffect === 'bass-boost') {
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = 120;
      shelf.gain.value = 11;
      head.connect(shelf);
      head = shelf;
    }

    // 8D Surround smooth L/R panner
    if (audioCfg.surround8D) {
      const panner = ctx.createStereoPanner();
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.25;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.92;
      lfo.connect(lfoGain).connect(panner.pan);
      lfo.start(ctx.currentTime + delaySeconds);
      lfo.stop(ctx.currentTime + delaySeconds + durationSeconds + 0.1);
      head.connect(panner);
      head = panner;
    }

    // Volume + Per-Segment Volume Automation + Fade In / Fade Out
    const gain = ctx.createGain();
    const targetVol = Math.min(2.0, audioCfg.volume / 100);
    const startAt = ctx.currentTime + delaySeconds;
    const endAt = startAt + Math.max(0.05, durationSeconds);

    if (audioCfg.fadeIn > 0) {
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.linearRampToValueAtTime(targetVol, Math.min(endAt, startAt + audioCfg.fadeIn));
    } else {
      gain.gain.setValueAtTime(targetVol, startAt);
    }

    if (audioCfg.volumeSegments && audioCfg.volumeSegments.length > 0) {
      const sortedSegs = [...audioCfg.volumeSegments].sort((a, b) => a.startTime - b.startTime);
      for (const seg of sortedSegs) {
        const sAt = startAt + Math.max(0, seg.startTime);
        const eAt = Math.min(endAt, startAt + Math.max(seg.startTime + 0.05, seg.endTime));
        if (sAt >= endAt || eAt <= startAt) continue;
        const segVol = Math.max(0.001, Math.min(2.0, seg.volume / 100));
        gain.gain.linearRampToValueAtTime(segVol, Math.min(endAt, sAt + 0.08));
        gain.gain.setValueAtTime(segVol, Math.max(sAt, eAt - 0.08));
        gain.gain.linearRampToValueAtTime(targetVol, eAt);
      }
    }

    if (audioCfg.fadeOut > 0) {
      const fadeOutStart = Math.max(startAt, endAt - audioCfg.fadeOut);
      gain.gain.setValueAtTime(targetVol, fadeOutStart);
      gain.gain.linearRampToValueAtTime(0.001, endAt);
    }

    head.connect(gain);
    gain.connect(this.masterGain);

    const syncOffset = audioCfg.syncOffset ?? 0;
    const safeOffset = Math.max(0, Math.min(buffer.duration - 0.02, offsetSeconds + syncOffset));
    src.start(startAt, safeOffset, Math.max(0.05, durationSeconds * playbackRate));
    this.activeSources.push({
      stop: () => {
        try {
          src.stop();
        } catch {
          // ignore
        }
      },
    });
  }
}
