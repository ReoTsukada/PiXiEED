const bank = {
  "violin": [
    {
      "pitch": 57,
      "layer": 0,
      "file": "violin-57-0.mp3"
    },
    {
      "pitch": 69,
      "layer": 0,
      "file": "violin-69-0.mp3"
    }
  ],
  "cello": [
    {
      "pitch": 45,
      "layer": 0,
      "file": "cello-45-0.mp3"
    },
    {
      "pitch": 55,
      "layer": 0,
      "file": "cello-55-0.mp3"
    }
  ],
  "flute": [
    {
      "pitch": 60,
      "layer": 0,
      "file": "flute-60-0.mp3"
    },
    {
      "pitch": 72,
      "layer": 0,
      "file": "flute-72-0.mp3"
    }
  ],
  "clarinet": [
    {
      "pitch": 53,
      "layer": 0,
      "file": "clarinet-53-0.mp3"
    },
    {
      "pitch": 65,
      "layer": 0,
      "file": "clarinet-65-0.mp3"
    }
  ],
  "trumpet": [
    {
      "pitch": 55,
      "layer": 0,
      "file": "trumpet-55-0.mp3"
    },
    {
      "pitch": 69,
      "layer": 0,
      "file": "trumpet-69-0.mp3"
    }
  ],
  "brass": [
    {
      "pitch": 48,
      "layer": 0,
      "file": "brass-48-0.mp3"
    },
    {
      "pitch": 62,
      "layer": 0,
      "file": "brass-62-0.mp3"
    }
  ],
  "harp": [
    {
      "pitch": 48,
      "layer": 0,
      "file": "harp-48-0.mp3"
    },
    {
      "pitch": 59,
      "layer": 0,
      "file": "harp-59-0.mp3"
    }
  ],
  "marimba": [
    {
      "pitch": 60,
      "layer": 0,
      "file": "marimba-60-0.mp3"
    },
    {
      "pitch": 71,
      "layer": 0,
      "file": "marimba-71-0.mp3"
    }
  ],
  "piano": [
    {
      "pitch": 45,
      "layer": 3,
      "file": "piano-45-3.mp3"
    },
    {
      "pitch": 45,
      "layer": 8,
      "file": "piano-45-8.mp3"
    },
    {
      "pitch": 60,
      "layer": 3,
      "file": "piano-60-3.mp3"
    },
    {
      "pitch": 60,
      "layer": 8,
      "file": "piano-60-8.mp3"
    },
    {
      "pitch": 69,
      "layer": 3,
      "file": "piano-69-3.mp3"
    },
    {
      "pitch": 69,
      "layer": 8,
      "file": "piano-69-8.mp3"
    }
  ],
  "landing": [
    {
      "pitch": 60,
      "layer": 0,
      "file": "landing.mp3"
    }
  ]
};
const decoded = new WeakMap();
const compressed = new Map();

function candidates(id) {
  return bank[id === 'piano-soft' ? 'piano' : id] || [];
}

function fetchRecording(file) {
  if (!compressed.has(file)) {
    compressed.set(file, fetch(new URL('/assets/audio/recorded/' + file, import.meta.url), {
      signal: AbortSignal.timeout(8000)
    }).then(response => {
      if (!response.ok) throw new Error('録音音源を読み込めません。');
      return response.arrayBuffer();
    }).catch(error => { compressed.delete(file); throw error; }));
  }
  return compressed.get(file);
}

export async function prepareRecordedVoices(context, ids) {
  if (typeof context.decodeAudioData !== 'function' || typeof context.createBufferSource !== 'function') return;
  if (!decoded.has(context)) decoded.set(context, new Map());
  const cache = decoded.get(context);
  const files = new Set([...ids].flatMap(id => candidates(id).map(sample => sample.file)));
  await Promise.all([...files].map(async file => {
    if (!cache.has(file)) {
      cache.set(file, { pending: fetchRecording(file).then(bytes => context.decodeAudioData(bytes.slice(0)))
        .then(buffer => { cache.set(file, { buffer }); })
        .catch(() => { cache.delete(file); }) });
    }
    await cache.get(file)?.pending;
  }));
}

export function scheduleRecordedVoice(context, profile, {
  frequency, velocity, onset, gateEnd, releaseEnd, peak, destination, registerNode
}) {
  const cache = decoded.get(context);
  if (!cache) return null;
  const pitch = 69 + 12 * Math.log2(frequency / 440);
  const targetLayer = profile.id === 'piano-soft' ? 3 : velocity < 74 ? 3 : 8;
  const options = candidates(profile.id).filter(sample => cache.get(sample.file)?.buffer);
  options.sort((a, b) => Math.abs(a.pitch - pitch) - Math.abs(b.pitch - pitch)
    || Math.abs(a.layer - targetLayer) - Math.abs(b.layer - targetLayer));
  const sample = options[0];
  if (!sample) return null;
  const source = context.createBufferSource();
  const amp = context.createGain();
  registerNode?.(source); registerNode?.(amp);
  source.buffer = cache.get(sample.file).buffer;
  const oneShot = profile.id === 'landing';
  const rate = oneShot ? 1 : 2 ** ((pitch - sample.pitch) / 12);
  source.playbackRate.value = rate;
  const naturalEnd = onset + source.buffer.duration / rate;
  const end = Math.min(naturalEnd, oneShot ? onset + 0.40 : releaseEnd);
  const fadeStart = Math.max(onset + 0.002, Math.min(gateEnd, end - 0.018));
  const gain = peak * (oneShot ? 1.8 : 1.35);
  amp.gain.setValueAtTime(0, onset);
  amp.gain.linearRampToValueAtTime(gain, Math.min(fadeStart, onset + 0.004));
  amp.gain.setValueAtTime(gain, fadeStart);
  amp.gain.linearRampToValueAtTime(0, end);
  source.connect(amp); amp.connect(destination);
  source.start(onset); source.stop(end);
  return { nodes: [], sources: [source], sum: null, filter: null, gain: amp, choke: null };
}
