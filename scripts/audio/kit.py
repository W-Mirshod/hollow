"""Cutting, re-pitching, layering and mastering for the recorded sound packs (see README.md)."""
import json, os, subprocess
import numpy as np, soundfile as sf, librosa
from scipy.signal import butter, sosfilt, fftconvolve

SR = 32000
SRC = os.environ.get('AUDIO_SRC', 'clips')
USED = set()
_cache = {}
_seed = np.random.default_rng(13)


def raw(clip):
    """One Freesound recording as mono 32 kHz, peak 1."""
    clip = str(clip)
    USED.add(clip)
    if clip not in _cache:
        x, rate = sf.read(f'{SRC}/{clip}.wav', dtype='float32', always_2d=True)
        x = x.mean(1)
        if rate != SR:
            x = librosa.resample(x, orig_sr=rate, target_sr=SR, res_type='soxr_hq')
        _cache[clip] = x / (np.abs(x).max() + 1e-9)
    return _cache[clip]


def band(x, hp=0, lp=0, order=2):
    if hp:
        x = sosfilt(butter(order, hp, 'highpass', fs=SR, output='sos'), x)
    if lp and lp < SR * .49:
        x = sosfilt(butter(order, lp, 'lowpass', fs=SR, output='sos'), x)
    return x.astype(np.float32)


def fade(x, fin=.002, fout=.04):
    x = np.array(x, dtype=np.float32)
    a, b = min(len(x) // 2, int(fin * SR)), min(len(x) // 2, int(fout * SR))
    if a:
        x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b:
        x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def bend(x, start, end=None):
    """Tape-style pitch: `start` semitones, gliding to `end`. Slower tape also makes the source sound bigger."""
    end = start if end is None else end
    if not start and not end:
        return x
    rate = lambda s: 2 ** (s / 12)
    length = int(len(x) / ((rate(start) + rate(end)) / 2))
    steps = 2 ** (np.linspace(start, end, length) / 12)
    at = np.cumsum(steps) - steps[0]
    if start > 0 or end > 0:
        x = band(x, lp=SR * .46 / rate(max(start, end)), order=6)
    return np.interp(at[at < len(x) - 1], np.arange(len(x)), x).astype(np.float32)


def cut(clip, a=0, b=None, st=0, to=None, hp=0, lp=0, fin=.002, fout=.04, snap=False, rev=False, drive=0):
    """Seconds a..b of a recording. snap moves the start onto the attack. st/to = semitones (glide)."""
    x = raw(clip)[int(a * SR):None if b is None else int(b * SR)]
    if snap:
        e = np.abs(x)
        first = int(np.argmax(e > .3 * e[:int(.6 * SR)].max()))
        x = x[max(0, first - int(.002 * SR)):]
        fin = min(fin, .001)
    x = band(bend(x, st, to), hp, lp)
    x = x / (np.abs(x).max() + 1e-9)
    if drive:
        x = np.tanh(x * drive) / np.tanh(drive)
    if rev:
        x = x[::-1]
    return fade(x, fin, fout)


def lay(*parts):
    """Layers: arrays, or (array, seconds, dB)."""
    parts = [p if isinstance(p, tuple) else (p, 0, 0) for p in parts]
    out = np.zeros(max(int(at * SR) + len(x) for x, at, _ in parts), dtype=np.float32)
    for x, at, db in parts:
        i = int(at * SR)
        out[i:i + len(x)] += x * 10 ** (db / 20)
    return out


def tone(f0, f1, length, attack=.004, curve=5):
    t = np.arange(int(length * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-t / (length * .18))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-curve * t / length)
    return fade(x, attack, .03)


def space(x, rt=2.5, mix=.5, lp=2600, hp=120, pre=.02, tail=None):
    """A dark synthetic hall for the sounds that must come from far away."""
    n = int((tail or rt) * SR)
    t = np.arange(n) / SR
    ir = _seed.standard_normal(n).astype(np.float32) * np.exp(-6.9 * t / rt)
    ir = band(ir, hp, lp)
    ir /= np.sqrt((ir ** 2).sum())
    wet = fftconvolve(x, ir)
    wet = np.concatenate([np.zeros(int(pre * SR)), wet])
    dry = np.zeros_like(wet)
    dry[:len(x)] = x
    level = np.abs(x).max() / (np.abs(wet).max() + 1e-9)
    return (dry * (1 - mix) + wet * level * mix).astype(np.float32)


def swell(x, power=2.2):
    return x * np.linspace(0, 1, len(x)) ** power


def loud(x, window=.1):
    """Loudest `window` seconds, weighted roughly the way ears weigh it (lows count less)."""
    y = band(np.concatenate([np.zeros(200), x]), hp=70, order=2)
    y = y + .6 * band(y, hp=1500, order=1)
    n = min(len(y), int(window * SR))
    e = np.convolve(y ** 2, np.ones(n) / n, 'valid')
    return 10 * np.log10(e.max() + 1e-12)


def master(x, target=None, peak=.89, window=.1):
    x = band(x, hp=28)
    if target is not None:
        x = x * 10 ** ((target - loud(x, window)) / 20)
        # Anything above the ceiling is rounded off, never clipped.
        knee = peak * .7
        over = np.abs(x) > knee
        x[over] = np.sign(x[over]) * (knee + (peak - knee) * np.tanh((np.abs(x[over]) - knee) / (peak - knee)))
    else:
        x = x / (np.abs(x).max() + 1e-9) * peak
    return trim(x)


def trim(x, floor=-54):
    e = np.abs(x) > np.abs(x).max() * 10 ** (floor / 20)
    last = len(x) - int(np.argmax(e[::-1]))
    return fade(x[:last], 0, min(.03, last / SR / 4))


MARK = .05  # seconds: a sync click every decoder has to place, so mp3 padding never shifts a gunshot


def pack(name, sounds, out, rate='64k', gap=.06):
    """Writes <name>.mp3 and returns {sound: [[start, length], ...]} measured from the sync click."""
    parts, index, at = [], {}, 0
    lead = np.zeros(int(.25 * SR), dtype=np.float32)
    lead[int(MARK * SR):int(MARK * SR) + 24] = np.hanning(24) * .9
    parts.append(lead)
    at = len(lead)
    for key, takes in sounds.items():
        index[key] = []
        for x in takes:
            index[key].append([round(at / SR - MARK, 4), round(len(x) / SR, 4)])
            pad = np.zeros(int(gap * SR), dtype=np.float32)
            parts += [x.astype(np.float32), pad]
            at += len(x) + len(pad)
    joined = np.concatenate(parts)
    wav = f'/tmp/{name}.wav'
    sf.write(wav, joined, SR, subtype='PCM_16')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', rate,
                    '-map_metadata', '-1', f'{out}/{name}.mp3'], check=True)
    os.unlink(wav)
    print(f'{name}: {len(joined) / SR:.1f} s, {os.path.getsize(f"{out}/{name}.mp3") // 1024} KB, '
          f'{sum(map(len, index.values()))} takes')
    return index


def write_json(path, value):
    with open(path, 'w') as f:
        json.dump(value, f, separators=(',', ':'))
        f.write('\n')
