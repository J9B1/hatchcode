"""Builds web/sounds from the licensed Universal Sound FX library: trims, shortens and crunches to toy-speaker quality.

Run: python make_sounds.py "path/to/Universal Sound FX". Needs numpy."""
import sys, wave
import numpy as np

LIB = sys.argv[1]
BIT, EAT = '8BIT/{}/8BIT_RETRO_', 'HUMAN/Eating_Drinking/EAT_'
RATE = 11025
# name: (file, longest length in seconds, loudness)
SOUNDS = {
    'tap': (BIT.format('Beeps') + 'Beep_1_Short', 1, .45), 'scan': (BIT.format('Beeps') + 'Beep_1_Sustained', 1, .8),
    'no': (BIT.format('Beeps') + 'Beep_Dirty', 1, .6), 'wake': (BIT.format('Beeps') + 'Beep_Glide_Up_Fast', 1, .7),
    'knock': (BIT.format('Hits_Bumps') + 'Hit_Bump_Distorted_Tap_Bright', .2, .8),
    'love': (BIT.format('Coin_Collect') + 'Coin_Collect_Two_Note_Bright_Fast', 1, .6), 'call': (BIT.format('Coin_Collect') + 'Coin_Collect_Two_Note_Twinkle', 1, .7),
    'egg': (BIT.format('Powerups') + 'Powerup_Spawn_Quick_Climbing', 1, .8), 'grow': (BIT.format('Powerups') + 'Powerup_Spawn_Bright_Repeating_Fading', 1, .8),
    'bite1': (EAT + 'Apple_Bite_01', .4, .95), 'bite2': (EAT + 'Apple_Bite_02', .4, .95), 'bite3': (EAT + 'Apple_Bite_03', .4, .95), 'bite4': (EAT + 'Apple_Bite_04', .4, .95),
    'gulp': (EAT + 'Swallow', .5, .95), 'strain': ('HUMAN/Body/BODY_Fart', .4, .8), 'plop': ('CARTOON/CARTOON_Plop_01', .4, .9), 'flush': ('FOLEY/TOILET/TOILET_Flush_Model_01', 2.0, .85),
}


def save(name, x, loud):
    x = np.round(x / (np.abs(x).max() or 1) * 40) / 40 * loud  # few steps of volume gives the crunchy edge
    with wave.open(f'web/sounds/{name}.wav', 'wb') as w:
        w.setparams((1, 2, RATE, 0, 'NONE', ''))
        w.writeframes((x * 32000).astype('<i2').tobytes())


for name, (file, longest, loud) in SOUNDS.items():
    with wave.open(f'{LIB}/{file}_mono.wav') as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1 and w.getframerate() == 44100, file
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float)
    x = x[:len(x) // 4 * 4].reshape(-1, 4).mean(1)  # 44100 to 11025
    x = x[np.argmax(np.abs(x) > np.abs(x).max() * .08):][:int(longest * RATE)].copy()  # start at the sound, not before it
    fade = min(len(x), int(RATE * min(.4, longest / 4)))
    x[-fade:] *= np.linspace(1, 0, fade)
    save(name, x, loud)

# Two the library lacks: a falling lullaby and a soft snore.
t = np.arange(int(.24 * RATE)) / RATE
note = lambda hz: (2 * np.abs(2 * ((t * hz) % 1) - 1) - 1) * np.exp(-t * 7)
save('sleep', np.concatenate([note(hz) for hz in (784, 659, 523, 392)]), .6)
t = np.arange(int(1.1 * RATE)) / RATE
save('snore', np.sign(np.sin(2 * np.pi * (62 + 14 * np.sin(t * 2.8)) * t)) * np.sin(np.pi * t / 1.1) ** 2, .22)
