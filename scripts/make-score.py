#!/usr/bin/env python3
"""
Turn a tune written out bar by bar into MusicXML: a melody staff with chord
symbols and words, over a guitar tab staff fingered in open position.

    python3 scripts/make-score.py tune.txt > tune.musicxml

The listing, one bar per line after the headers:

    title: Old Tune
    composer: Trad.
    key: 0              (fifths: -1 is F, 2 is D)
    time: 4/4
    tempo: Medium Tempo (optional words over the first bar)

    D4/8:A                         <- a pickup bar is just a short first bar
    [C] E4/4:bout G4/4:3 G4/4:miles G4/8:from G4/8:the

Notes are PITCH/LENGTH: lengths 1 2 4 8 16, a dot after for dotted. Then:
  :word      the word or syllable sung to it; end it with - when the word goes on
  ~          tied to the next note
  (  )       a slur starts or ends on this note
  @3.2       played on string 3, fret 2, overriding the chosen fingering
  r/4        a rest; r/1 a whole bar's rest
  [Dm]       a chord symbol over the next note

Notes are written as on the page, for guitar sounding an octave lower, as
guitar music is. The tab gives the sounding pitch.
"""
import re
import sys
from xml.sax.saxutils import escape

DIVISIONS = 8  # per quarter note, so a 32nd note is the shortest
LENGTH = {'1': 32, '2': 16, '4': 8, '8': 4, '16': 2, '32': 1}
TYPE = {'1': 'whole', '2': 'half', '4': 'quarter', '8': 'eighth', '16': '16th', '32': '32nd'}
STEP_PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
# Standard tuning, string 1 (high E) to 6 (low E), as MIDI numbers
TUNING = {1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40}
TUNING_LINES = [('E', 2), ('A', 2), ('D', 3), ('G', 3), ('B', 3), ('E', 4)]  # line 1 (bottom) up
KINDS = [('maj7', 'major-seventh'), ('m7b5', 'half-diminished'), ('m7', 'minor-seventh'),
         ('dim7', 'diminished-seventh'), ('dim', 'diminished'), ('aug', 'augmented'),
         ('sus4', 'suspended-fourth'), ('sus2', 'suspended-second'), ('m6', 'minor-sixth'),
         ('6', 'major-sixth'), ('9', 'dominant-ninth'), ('7', 'dominant'), ('m', 'minor'), ('', 'major')]

NOTE = re.compile(r"^(?P<pitch>[A-G](?:#|b)?\d|r)/(?P<len>1|2|4|8|16|32)(?P<dot>\.?)"
                  r"(?P<flags>[~()]*)(?:@(?P<string>\d)\.(?P<fret>\d+))?(?::(?P<word>.+))?$")


def midi_of(pitch):
    step, rest = pitch[0], pitch[1:]
    alter = 1 if rest.startswith('#') else -1 if rest.startswith('b') else 0
    octave = int(rest.lstrip('#b'))
    return (octave + 1) * 12 + STEP_PC[step] + alter, step, alter, octave


def fingering(sounding):
    """Open position: an open string where there is one, else the lowest fret."""
    options = [(string, sounding - open_) for string, open_ in TUNING.items() if 0 <= sounding - open_ <= 4]
    if not options:
        options = [(string, sounding - open_) for string, open_ in TUNING.items() if 0 <= sounding - open_ <= 15]
    return min(options, key=lambda o: (o[1] != 0, o[1], o[0]))


def harmony_xml(symbol):
    m = re.match(r'^([A-G])(#|b)?(.*?)(?:/([A-G])(#|b)?)?$', symbol)
    if not m:
        raise SystemExit(f'Cannot read the chord {symbol!r}')
    root, acc, quality, bass, bass_acc = m.groups()
    kind = dict(KINDS).get(quality)
    if kind is None:
        raise SystemExit(f'Unknown chord quality in {symbol!r}')
    out = [f'<harmony><root><root-step>{root}</root-step>']
    if acc:
        out.append(f'<root-alter>{1 if acc == "#" else -1}</root-alter>')
    out.append(f'</root><kind text="{escape(quality)}">{kind}</kind>')
    if bass:
        out.append(f'<bass><bass-step>{bass}</bass-step>')
        if bass_acc:
            out.append(f'<bass-alter>{1 if bass_acc == "#" else -1}</bass-alter>')
        out.append('</bass>')
    out.append('</harmony>')
    return ''.join(out)


def parse(text):
    headers, bars = {}, []
    # A song file may carry its words after the tune; they are not music
    text = text.split('\n=== words', 1)[0]
    for raw in text.splitlines():
        # A comment is a # standing on its own, so a sharp (F#4, [F#m]) is not one
        line = re.split(r'(?:^|\s)#(?:\s|$)', raw, maxsplit=1)[0].rstrip()
        if not line.strip():
            continue
        header = re.match(r'^(title|composer|key|time|tempo|mode|page|library):\s*(.*)$', line.strip())
        if header and not bars:
            headers[header.group(1)] = header.group(2).strip()
            continue
        tokens = re.findall(r'\[[^\]]+\]|\S+', line.replace('|', ' '))
        bars.append(tokens)
    return headers, bars


def build(headers, bars):
    beats, beat_type = (int(v) for v in headers.get('time', '4/4').split('/'))
    bar_length = DIVISIONS * 4 * beats // beat_type
    fifths = int(headers.get('key', '0'))
    melody, tab = [], []
    in_word = False

    for number, tokens in enumerate(bars):
        notes, total, chord = [], 0, None
        for token in tokens:
            if token.startswith('['):
                chord = token[1:-1]
                continue
            m = NOTE.match(token)
            if not m:
                raise SystemExit(f'Bar {number + 1}: cannot read {token!r}')
            length = LENGTH[m['len']] * (3 if m['dot'] else 2) // 2
            if m['pitch'] == 'r' and m['len'] == '1':
                length = bar_length
            notes.append((m, length, chord))
            total += length
            chord = None
        pickup = number == 0 and total < bar_length
        if total != bar_length and not pickup and number != len(bars) - 1:
            raise SystemExit(f'Bar {number + 1} holds {total / DIVISIONS} beats, not {bar_length / DIVISIONS}')

        mel = [f'<measure number="{0 if pickup else number + (0 if bars and _has_pickup(bars, bar_length) else 1)}"'
               f'{" implicit=\"yes\"" if pickup else ""}>']
        tb = [mel[0]]
        if number == 0:
            mel.append(f'<attributes><divisions>{DIVISIONS}</divisions><key><fifths>{fifths}</fifths></key>'
                       f'<time{" symbol=\"common\"" if (beats, beat_type) == (4, 4) else ""}><beats>{beats}</beats>'
                       f'<beat-type>{beat_type}</beat-type></time><clef><sign>G</sign><line>2</line></clef>'
                       f'<transpose><diatonic>-7</diatonic><chromatic>-12</chromatic></transpose></attributes>')
            if headers.get('tempo'):
                mel.append(f'<direction placement="above"><direction-type><words>{escape(headers["tempo"])}</words>'
                           f'</direction-type></direction>')
            tuning = ''.join(f'<staff-tuning line="{i + 1}"><tuning-step>{s}</tuning-step><tuning-octave>{o}</tuning-octave></staff-tuning>'
                             for i, (s, o) in enumerate(TUNING_LINES))
            tb.append(f'<attributes><divisions>{DIVISIONS}</divisions><key><fifths>{fifths}</fifths></key>'
                      f'<time{" symbol=\"common\"" if (beats, beat_type) == (4, 4) else ""}><beats>{beats}</beats>'
                      f'<beat-type>{beat_type}</beat-type></time><clef><sign>TAB</sign><line>5</line></clef>'
                      f'<staff-details><staff-lines>6</staff-lines>{tuning}</staff-details></attributes>')

        for m, length, chord in notes:
            if chord:
                mel.append(harmony_xml(chord))
            kind = TYPE[m['len']]
            dot = '<dot/>' if m['dot'] else ''
            if m['pitch'] == 'r':
                whole = m['len'] == '1'
                rest = f'<rest{" measure=\"yes\"" if whole else ""}/><duration>{length}</duration><voice>1</voice>' + \
                       ('' if whole else f'<type>{kind}</type>{dot}')
                mel.append(f'<note>{rest}</note>')
                tb.append(f'<note>{rest}</note>')
                continue
            midi, step, alter, octave = midi_of(m['pitch'])
            flags = m['flags'] or ''
            tie_start = '~' in flags
            tie_stop = getattr(build, '_tie_open', False)
            ties = (('<tie type="stop"/>' if tie_stop else '') + ('<tie type="start"/>' if tie_start else ''))
            notations = (('<tied type="stop"/>' if tie_stop else '') + ('<tied type="start"/>' if tie_start else '') +
                         ('<slur type="start" number="1"/>' if '(' in flags else '') +
                         ('<slur type="stop" number="1"/>' if ')' in flags else ''))
            build._tie_open = tie_start
            pitch = f'<pitch><step>{step}</step>{f"<alter>{alter}</alter>" if alter else ""}<octave>{octave}</octave></pitch>'
            lyric = ''
            word = m['word']
            if word and not tie_stop:
                continues = word.endswith('-')
                word = word.rstrip('-')
                syllabic = ('middle' if continues else 'end') if in_word else ('begin' if continues else 'single')
                in_word = continues
                lyric = f'<lyric number="1"><syllabic>{syllabic}</syllabic><text>{escape(word)}</text></lyric>'
            mel.append(f'<note>{pitch}<duration>{length}</duration>{ties}<voice>1</voice><type>{kind}</type>{dot}'
                       f'{f"<notations>{notations}</notations>" if notations else ""}{lyric}</note>')
            sounding = midi - 12
            if m['string']:
                string, fret = int(m['string']), int(m['fret'])
                if TUNING[string] + fret != sounding:
                    raise SystemExit(f'Bar {number + 1}: string {string} fret {fret} is not {m["pitch"]}')
            else:
                string, fret = fingering(sounding)
            spitch = f'<pitch><step>{step}</step>{f"<alter>{alter}</alter>" if alter else ""}<octave>{octave - 1}</octave></pitch>'
            tb.append(f'<note>{spitch}<duration>{length}</duration>{ties}<voice>1</voice><type>{kind}</type>{dot}'
                      f'<notations>{notations}<technical><string>{string}</string><fret>{fret}</fret></technical></notations></note>')
        if number == len(bars) - 1:
            barline = '<barline location="right"><bar-style>light-heavy</bar-style></barline>'
            mel.append(barline)
            tb.append(barline)
        mel.append('</measure>')
        tb.append('</measure>')
        melody.append(''.join(mel))
        tab.append(''.join(tb))

    title = escape(headers.get('title', 'Untitled'))
    composer = escape(headers.get('composer', ''))
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>{title}</work-title></work>
<identification><creator type="composer">{composer}</creator></identification>
<part-list>
<score-part id="P1"><part-name>Melody</part-name></score-part>
<score-part id="P2"><part-name>Guitar tab</part-name></score-part>
</part-list>
<part id="P1">
{chr(10).join(melody)}
</part>
<part id="P2">
{chr(10).join(tab)}
</part>
</score-partwise>
'''


def _has_pickup(bars, bar_length):
    first = sum(LENGTH[m['len']] * (3 if m['dot'] else 2) // 2
                for m in (NOTE.match(t) for t in bars[0] if not t.startswith('[')) if m)
    return first < bar_length


if __name__ == '__main__':
    source = open(sys.argv[1]).read() if len(sys.argv) > 1 else sys.stdin.read()
    sys.stdout.write(build(*parse(source)))
