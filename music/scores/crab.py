# 《回文卡農》Crab Canon — original composition for this project, CC0.
# D major, 4/4, bright. A crab canon over a palindromic piece: the second voice plays the first voice's melody
# backwards at the same time, and every bar of the accompaniment is mirrored about the middle of the piece, so the
# music reads the same forwards and backwards — it suits the timeline played in either direction, and loops
# seamlessly (its end is its beginning).
#
# How it stays in tune: the chords are a palindrome bar by bar (bar k and bar 33-k share a chord), and the melody
# keeps to chord tones on the beats, so the backwards voice always lands on the chord it is heard against.
import os, importlib.util
_s = importlib.util.spec_from_file_location('c', os.path.join(os.path.dirname(__file__), '_common.py')); c = importlib.util.module_from_spec(_s); _s.loader.exec_module(c)
TITLE = 'Crab Canon (回文卡農)'
BPM = 116
GAIN = {'flute': 0.62, 'pizzicato_strings': 0.5, 'orchestral_harp': 0.55, 'contrabass': 0.5, 'taiko_drum': 0.45, 'string_ensemble_1': 0.3, 'tubular_bells': 0.4}
RELEASE = {'orchestral_harp': 1.1, 'pizzicato_strings': 0.5, 'taiko_drum': 0.7, 'tubular_bells': 2.5}

BARS = 32
T = BARS * 4                                     # beats in the piece
CH = {'D': ['D3', 'A3', 'D4', 'F#4'], 'A': ['A2', 'E3', 'A3', 'C#4'], 'Bm': ['B2', 'F#3', 'B3', 'D4'], 'F#m': ['F#2', 'C#3', 'F#3', 'A3'],
      'G': ['G2', 'D3', 'G3', 'B3'], 'Em': ['E2', 'B2', 'E3', 'G3']}
HALF = ['D', 'D', 'G', 'A', 'D', 'A', 'Bm', 'F#m', 'G', 'D', 'Em', 'A', 'D', 'G', 'A', 'D']
PROG = HALF + HALF[::-1]                         # bar k and bar 33-k share a chord

# the first voice, bars 5–28 (the second voice plays it backwards); chord tones on the beats
MELODY = c.parse(
    'A5:1 F#5:.5 G5:.5 A5:1 D6:1 '        # 5  D
    'C#6:1 B5:.5 A5:.5 E5:1 A5:1 '        # 6  A
    'B5:1 A5:.5 G5:.5 F#5:1 D5:1 '        # 7  Bm
    'C#5:1 E5:.5 F#5:.5 A5:2 '            # 8  F#m
    'B5:1 A5:.5 G5:.5 D5:1 G5:1 '         # 9  G
    'F#5:1.5 E5:.5 D5:1 A5:1 '            # 10 D
    'G5:1 F#5:.5 E5:.5 B5:1 G5:1 '        # 11 Em
    'A5:1 B5:.5 C#6:.5 E6:1 C#6:1 '       # 12 A
    'D6:2 A5:1 F#5:1 '                    # 13 D
    'G5:1 B5:1 D6:1 B5:1 '                # 14 G
    'A5:.5 B5:.5 C#6:.5 B5:.5 A5:1 E5:1 ' # 15 A
    'D5:1 F#5:1 A5:2 '                    # 16 D
    'A5:1 D6:1 F#5:1 A5:1 '               # 17 D
    'E5:1 A5:.5 B5:.5 C#6:1 A5:1 '        # 18 A
    'B5:1.5 A5:.5 G5:1 D5:1 '             # 19 G
    'F#5:1 E5:.5 F#5:.5 A5:2 '            # 20 D
    'C#6:1 B5:.5 A5:.5 E5:1 C#5:1 '       # 21 A
    'E5:1 G5:1 B5:1 G5:1 '                # 22 Em
    'A5:1 F#5:1 D5:1 F#5:1 '              # 23 D
    'G5:1 A5:.5 B5:.5 D6:1 B5:1 '         # 24 G
    'F#5:1 A5:.5 B5:.5 C#6:2 '            # 25 F#m
    'B5:1 D6:1 F#5:1 B5:1 '               # 26 Bm
    'C#6:.5 B5:.5 A5:.5 B5:.5 C#6:1 E6:1 '# 27 A
    'D6:3 - :1')                          # 28 D

def mirror(e):
    """an event played backwards about the middle of the piece: it ends where it began"""
    b, inst, note, d, vel, pan, sus = e
    return (T - b - d, inst, note, d, vel, -pan, sus)

def events():
    ev = []
    # the accompaniment of the first half; the second half is its mirror image
    half = []
    for k, ch in enumerate(HALF):
        b0, notes = k * 4, CH[ch]
        intro = k < 4
        for i, idx in enumerate((0, 1, 2, 3, 2, 3, 2, 1)):             # harp in eighths
            half.append((b0 + i * .5, 'orchestral_harp', notes[idx], .5, .5 if i in (0, 4) else .38, -.25, False))
        half.append((b0, 'contrabass', notes[0], 2, .4, 0, True))
        half.append((b0 + 2, 'contrabass', notes[1] if notes[1][-1] in '23' else c.tr(notes[1], -12), 2, .32, 0, True))
        if not intro:
            for t, v in ((0, 1), (1.5, .5), (3, .6)):                   # a pattern that is its own mirror
                half.append((b0 + t, 'taiko_drum', 'D4', 1, .35 * v, .1, False))
            half.append((b0, 'string_ensemble_1', notes[1], 4, .14, 0, True))
            half.append((b0, 'string_ensemble_1', notes[3], 4, .11, 0, True))
    ev += half + [mirror(e) for e in half]
    # the crab canon: the first voice forwards, the second voice the same melody backwards
    v1 = []
    c.line(v1, 4 * 4, MELODY, 'flute', .6, -.2)
    ev += v1 + [mirror(e) for e in v1]
    # the middle bars brighter: both voices doubled an octave down in pizzicato (bars 9–24, itself symmetric)
    for e in v1:
        if 8 * 4 <= e[0] < 24 * 4 and e[0] + e[3] <= 24 * 4:
            d = (e[0], 'pizzicato_strings', c.tr(e[2], -12), e[3], .45, .3, False)
            ev += [d, mirror(d)]
    # a bell at the turning point of the palindrome
    ev.append((T / 2 - 2, 'tubular_bells', 'D5', 4, .5, 0, False))
    return ev
