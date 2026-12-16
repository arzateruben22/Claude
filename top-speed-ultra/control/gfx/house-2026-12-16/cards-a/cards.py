# Authoring aid for the house card art (cards A: tyre-shop, diamond-nights, game-night, coast-patrol).
# The SVG files in src/game/house/art/<collection>/ are the source of truth; this script holds the same hand-drawn
# bodies and wraps each in the shared card frame (gradient background, floor band at y=172, ellipse shadow,
# 2 px outline group in the collection's dark tone). Tokens in a body: $D dark tone, $A accent, $P the card's id
# prefix (unique per card so ids never collide when cards are inlined into one page).
# Run from the game folder: python3 control/gfx/house-2026-12-16/cards-a/cards.py [collection ...]
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.normpath(os.path.join(HERE, '../../../../src/game/house/art'))

PAL = {
    'tyre-shop': ('#3A4250', '#1E232B', '#12151A', '#F2B33D'),
    'diamond-nights': ('#3B2A6B', '#1B1640', '#0F0B26', '#FFD27A'),
    'game-night': ('#1C6178', '#0E2A3A', '#071A24', '#5EE3C1'),
    'coast-patrol': ('#1A4478', '#0A1A33', '#06101F', '#FF5A68'),
}

CARDS = {}


def card(col, name, body, shadow=(120, 194, 60, 8), defs=''):
    CARDS.setdefault(col, []).append((name, body, shadow, defs))


def frame(col, name, body, shadow, defs):
    top, bot, D, A = PAL[col]
    P = f'{col}-{name}'
    sub = lambda s: s.replace('$D', D).replace('$A', A).replace('$P', P)
    cx, cy, rx, ry = shadow
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">'
        f'<defs><linearGradient id="{P}-bg" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
        f'<stop offset="1" stop-color="{bot}"/></linearGradient>{sub(defs)}</defs>'
        f'<rect width="240" height="240" fill="url(#{P}-bg)"/>'
        f'<path d="M0 172h240v68H0z" fill="{D}" opacity=".28"/>'
        f'<path d="M0 172h240" stroke="#fff" stroke-opacity=".1" stroke-width="2"/>'
        f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{D}" opacity=".35"/>'
        f'<g stroke="{D}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">{sub(body)}</g></svg>\n'
    )
    return re.sub(r'>\s+<', '><', svg.strip()).replace('\n', '') + '\n'


# ---------------------------------------------------------------- tyre-shop
# rubber #2E333B/#1B1F25/#565F6E; chrome #B9C2CE/#8A94A3/#EEF2F6; amber $A/#C4862A/#FFD27E; wood #B07A45/#8A5A30/#D39C63

card('tyre-shop', 'hubcap-clock', '''
<path d="M102 166l-10 28h56l-10-28z" fill="#8A94A3"/>
<circle cx="120" cy="106" r="72" fill="#B9C2CE"/>
<path d="M62.8 73A66 66 0 0 1 142.6 44" fill="none" stroke="#EEF2F6" stroke-width="6"/>
<path d="M185 117.5A66 66 0 0 1 77.6 156.6" fill="none" stroke="#8A94A3" stroke-width="7"/>
<circle cx="120" cy="106" r="58" fill="#A3ADBA"/>
<circle cx="120" cy="106" r="40" fill="none" stroke-width="20" stroke-dasharray="4 27.42" stroke-dashoffset="-13.7"/>
<circle cx="120" cy="106" r="40" fill="none" stroke="#2E333B" stroke-width="15" stroke-dasharray="4 27.42" stroke-dashoffset="-13.7"/>
<path d="M120 50v6M176 106h-6M120 162v-6M64 106h6" stroke-width="9"/>
<path d="M120 50v6M176 106h-6M120 162v-6M64 106h6" stroke="$A" stroke-width="5"/>
<path d="M120 106l-24-14M120 106l36-21" stroke-width="10"/>
<path d="M120 106l-24-14M120 106l36-21" stroke="$A" stroke-width="6"/>
<circle cx="120" cy="106" r="14" fill="$A"/>
<circle cx="116" cy="102" r="5" fill="#FFD27E" stroke="none"/>
''', shadow=(120, 195, 52, 8))

card('tyre-shop', 'shop-rag-curtains', '''
<rect x="62" y="46" width="116" height="120" fill="#D9CFBD"/>
<rect x="70" y="54" width="100" height="104" fill="#56708F"/>
<path d="M84 150l36-90M108 156l40-96" stroke="#8EA6C0" stroke-width="7" stroke-opacity=".7"/>
<path d="M120 54v104M70 106h100" stroke-width="8"/>
<path d="M120 54v104M70 106h100" stroke="#D9CFBD" stroke-width="4"/>
<rect x="56" y="162" width="128" height="9" rx="2" fill="#B07A45"/>
<path d="M36 44h168" stroke-width="8"/>
<path d="M36 44h168" stroke="#B9C2CE" stroke-width="4"/>
<circle cx="34" cy="44" r="7" fill="$A"/><circle cx="206" cy="44" r="7" fill="$A"/>
<g id="$P-l">
<use href="#$P-s" fill="#C9443A"/>
<g clip-path="url(#$P-k)" stroke="none">
<path d="M40 40h38v44H40zM78 162h40v40H78z" fill="#E25A4E"/>
<path d="M78 84h40v44H78z" fill="#3F6EA8"/>
<path d="M40 128h38v34H40z" fill="#A8362E"/>
<path d="M66 50c-2 30 6 56 10 70c-4 20-8 44-8 70" fill="none" stroke="#8E2C25" stroke-width="5" stroke-opacity=".55"/>
<path d="M40 84h80M78 40v170M40 128h80M40 162h80" stroke="#F1E7DA" stroke-width="3"/>
</g>
<use href="#$P-s" fill="none"/>
<path d="M55 113h40l-3 12H58z" fill="$A"/>
<circle cx="88" cy="119" r="5" fill="#C4862A"/>
</g>
<use href="#$P-l" transform="matrix(-1 0 0 1 240 0)"/>
''', shadow=(120, 192, 86, 7), defs='''
<path id="$P-s" d="M44 44h62c-4 34-12 60-18 76c10 22 14 48 12 70H42c2-28 8-52 16-70c-8-20-14-42-14-76z"/>
<clipPath id="$P-k"><use href="#$P-s"/></clipPath>''')

card('tyre-shop', 'tyre-stack-table', '''
<path d="M62 148C54 156 54 172 62 180A58 14 0 0 0 178 180C186 172 186 156 178 148A58 14 0 0 1 62 148z" fill="#3A4049"/>
<path d="M72 164a48 13 0 0 0 96 0" fill="none" stroke="#1B1F25" stroke-width="12" stroke-dasharray="4 6" stroke-linecap="butt"/>
<path d="M60 156c-2 6-2 12 0 18M66 153a56 13 0 0 0 40 11" fill="none" stroke="#6A7484" stroke-width="3"/>
<path d="M180 156c2 6 2 12 0 18" fill="none" stroke="#262A31" stroke-width="4"/>
<path d="M62 116C54 124 54 140 62 148A58 14 0 0 0 178 148C186 140 186 124 178 116A58 14 0 0 1 62 116z" fill="#3A4049"/>
<path d="M72 132a48 13 0 0 0 96 0" fill="none" stroke="#1B1F25" stroke-width="12" stroke-dasharray="4 6" stroke-linecap="butt"/>
<path d="M60 124c-2 6-2 12 0 18M66 121a56 13 0 0 0 40 11" fill="none" stroke="#6A7484" stroke-width="3"/>
<path d="M180 124c2 6 2 12 0 18" fill="none" stroke="#262A31" stroke-width="4"/>
<path d="M62 84C54 92 54 108 62 116A58 14 0 0 0 178 116C186 108 186 92 178 84A58 14 0 0 1 62 84z" fill="#3A4049"/>
<path d="M72 100a48 13 0 0 0 96 0" fill="none" stroke="#1B1F25" stroke-width="12" stroke-dasharray="4 6" stroke-linecap="butt"/>
<path d="M60 92c-2 6-2 12 0 18M66 89a56 13 0 0 0 40 11" fill="none" stroke="#6A7484" stroke-width="3"/>
<path d="M180 92c2 6 2 12 0 18" fill="none" stroke="#262A31" stroke-width="4"/>
<path d="M44 74a76 20 0 0 0 152 0v8a76 20 0 0 1-152 0z" fill="#B07A2A"/>
<ellipse cx="120" cy="74" rx="76" ry="20" fill="$A"/>
<path d="M56 70a64 14 0 0 1 64-11" fill="none" stroke="#FFD27E" stroke-width="4"/>
<path d="M78 80q40 9 84 0M100 66q30-4 56 2" fill="none" stroke="#C4862A" stroke-width="2"/>
<path d="M128 50h18v14a9 3 0 0 1-18 0z" fill="#E9E2D3"/>
<path d="M146 54q9 0 9 6t-9 6" fill="none" stroke-width="5"/>
<path d="M146 54q9 0 9 6t-9 6" fill="none" stroke="#E9E2D3" stroke-width="2"/>
<ellipse cx="137" cy="50" rx="9" ry="3" fill="#6B4A2E"/>
''', shadow=(120, 195, 68, 8))

card('tyre-shop', 'compressor-lamp', '''
<path d="M154 128c22 4 26 26 14 40c-10 12-2 22 16 22" fill="none" stroke-width="8"/>
<path d="M154 128c22 4 26 26 14 40c-10 12-2 22 16 22" fill="none" stroke="#2E333B" stroke-width="4"/>
<circle cx="90" cy="184" r="11" fill="#2E333B"/><circle cx="150" cy="184" r="11" fill="#2E333B"/>
<circle cx="90" cy="184" r="4" fill="#B9C2CE"/><circle cx="150" cy="184" r="4" fill="#B9C2CE"/>
<rect x="86" y="100" width="68" height="86" rx="30" fill="$A"/>
<path d="M142 108q10 10 10 32v14q0 18-10 26" fill="none" stroke="#C4862A" stroke-width="9" stroke-linecap="butt"/>
<path d="M98 118v46" stroke="#FFD27E" stroke-width="6"/>
<path d="M88 126h64M88 162h64" stroke="#C4862A" stroke-width="3"/>
<rect x="150" y="122" width="10" height="12" rx="2" fill="#B9C2CE"/>
<circle cx="120" cy="144" r="13" fill="#F1EEE6"/>
<path d="M120 144l7-7" stroke="#C9443A" stroke-width="3"/>
<path d="M120 100V80" stroke-width="9"/><path d="M120 100V80" stroke="#B9C2CE" stroke-width="5"/>
<rect x="111" y="72" width="18" height="10" rx="2" fill="#8A5A30"/>
<path d="M96 34h48l20 46H76z" fill="#EFE3C8"/>
<path d="M132 34h12l20 46h-20z" fill="#D2C3A2" stroke="none"/>
<path d="M94 40l-14 34" stroke="#FFF8E6" stroke-width="3"/>
<path d="M79 74h82" stroke="$A" stroke-width="4"/>
<ellipse cx="120" cy="80" rx="44" ry="6" fill="#FFE9A8"/>
''', shadow=(122, 194, 56, 7))

card('tyre-shop', 'restored-tyres-neon', '''
<path d="M58 140h8v50h-8zM174 140h8v50h-8z" fill="#4B5361"/>
<path d="M48 188h28v5H48zM164 188h28v5h-28z" fill="#2E333B"/>
<g transform="translate(0 -8)">
<rect x="30" y="54" width="180" height="104" rx="20" fill="#E9DFC8"/>
<path d="M46 152h148" stroke="#C9BC9F" stroke-width="7" stroke-linecap="butt"/>
<path d="M36 128V72q0-12 14-12h80" fill="none" stroke="#FFF8E6" stroke-width="3"/>
<rect x="37" y="61" width="166" height="90" rx="16" fill="none" stroke="$A" stroke-width="3"/>
<rect x="44" y="68" width="152" height="76" rx="10" fill="#1B1F26"/>
<path d="M34 106h1M205 106h1" stroke="#8A94A3" stroke-width="5"/>
<use href="#$P-n" stroke="$A" stroke-width="11" opacity=".9" filter="url(#$P-g)"/>
<use href="#$P-n" stroke="$A" stroke-width="5"/>
<use href="#$P-n" stroke="#FFF3D6" stroke-width="2"/>
</g>
''', shadow=(120, 193, 78, 7), defs='''
<filter id="$P-g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
<path id="$P-n" fill="none" d="M90 106a18 30 0 1 0 36 0a18 30 0 1 0-36 0M99 106a9 15 0 1 0 18 0a9 15 0 1 0-18 0M105 106a3 5 0 1 0 6 0a3 5 0 1 0-6 0M108 76h26a18 30 0 0 1 0 60h-26M121 76a18 30 0 0 1 0 60M54 90h24M46 106h32M54 122h24M175 92v28M161 106h28M166 97l18 18M184 97l-18 18"/>''')

card('tyre-shop', 'shop-tee', '''
<path d="M62 84Q120 58 178 84" fill="none" stroke-width="12"/>
<path d="M62 84Q120 58 178 84" fill="none" stroke="#B07A45" stroke-width="8"/>
<path d="M100 74q20 16 40 0l28 6l30 26l-16 20l-14-10v70q-48 6-96 0v-70l-14 10l-16-20l30-26z" fill="#E0A231"/>
<path d="M154 120v68q8 0 14-2v-70zM168 116l14 10l6-7l-14-12z" fill="#B97F1E" stroke="none"/>
<path d="M100 74q20 16 40 0q-20 6-40 0z" fill="#8A5A1E"/>
<path d="M78 84l18-6M50 104l20-18" stroke="#F7C764" stroke-width="4"/>
<path d="M76 178q44 6 88 0" fill="none" stroke="#B97F1E" stroke-width="2"/>
<circle cx="120" cy="130" r="17" fill="none" stroke-width="8"/>
<circle cx="120" cy="130" r="22.5" fill="none" stroke-width="4" stroke-dasharray="4 3.07" stroke-linecap="butt"/>
<circle cx="120" cy="130" r="5" fill="$D"/>
<path d="M120 76V52a10 10 0 1 1 10-10" fill="none" stroke-width="7"/>
<path d="M120 76V52a10 10 0 1 1 10-10" fill="none" stroke="#B9C2CE" stroke-width="3"/>
''', shadow=(120, 196, 50, 7))

card('tyre-shop', 'canvas-work-jacket', '''
<ellipse cx="120" cy="190" rx="28" ry="6" fill="#2E333B"/>
<rect x="116" y="150" width="8" height="38" fill="#4B5361"/>
<path d="M108 66V50h24v16z" fill="#8A919C"/>
<ellipse cx="120" cy="50" rx="12" ry="4" fill="#A9B0BA"/>
<path d="M80 72q-16 4-18 24l-6 64l18 2l4-58z" fill="#CFA064"/>
<path d="M160 72q16 4 18 24l6 64l-18 2l-4-58z" fill="#8F6635"/>
<path d="M56 152l18 2v8l-18-2zM184 152l-18 2v8l18-2z" fill="#6E4C28"/>
<path d="M106 64q14 6 28 0l26 8q6 4 6 18l-2 68q-44 8-88 0l-2-68q0-14 6-18z" fill="#B98A4E"/>
<path d="M152 74l8-2q6 4 6 18l-2 68q-6 2-12 2z" fill="#8F6635" stroke="none"/>
<path d="M86 78q8-6 18-8" stroke="#E0B97C" stroke-width="4"/>
<path d="M88 98h22v18H88zM130 98h22v18h-22zM84 128h26v24H84zM130 128h26v24h-26z" fill="#A87A42"/>
<path d="M88 104h22M130 104h22" fill="none"/>
<path d="M120 84v78" fill="none"/>
<path d="M80 152q40 8 80 0" fill="none" stroke="$A" stroke-width="1.5" stroke-dasharray="3 3"/>
<circle cx="120" cy="100" r="3.5" fill="$A"/><circle cx="120" cy="120" r="3.5" fill="$A"/><circle cx="120" cy="140" r="3.5" fill="$A"/>
<path d="M107 63l-12 7l7 20l17-8zM133 63l12 7l-7 20l-17-8z" fill="#5A3A22"/>
''', shadow=(120, 194, 40, 6))

card('tyre-shop', 'mounted-and-balanced', '''
<rect x="60" y="30" width="120" height="158" fill="#2A2F37"/>
<g clip-path="url(#$P-k)" stroke="none">
<rect x="66" y="36" width="108" height="146" fill="$A"/>
<circle cx="120" cy="108" r="50" fill="none" stroke="#FFCF6E" stroke-width="100" stroke-dasharray="9.82 9.82" stroke-linecap="butt"/>
<rect x="66" y="152" width="108" height="30" fill="#2E333B"/>
</g>
<rect x="66" y="36" width="108" height="146" fill="none"/>
<path d="M66 152h108" stroke-width="3"/>
<path d="M120 140l-14 14h28z" fill="#B9C2CE"/>
<circle cx="120" cy="104" r="34" fill="#2E333B"/>
<path d="M92 90a30 30 0 0 1 34-20" fill="none" stroke="#5A6372" stroke-width="4"/>
<circle cx="120" cy="104" r="19" fill="#B9C2CE"/>
<circle cx="120" cy="104" r="12" fill="#8A94A3"/>
<circle cx="120" cy="96" r="2.4" fill="$D"/><circle cx="127.6" cy="101.5" r="2.4" fill="$D"/><circle cx="124.7" cy="110.5" r="2.4" fill="$D"/><circle cx="115.3" cy="110.5" r="2.4" fill="$D"/><circle cx="112.4" cy="101.5" r="2.4" fill="$D"/>
<path d="M80 86a46 46 0 0 0 0 36M160 86a46 46 0 0 1 0 36" fill="none" stroke-width="5"/>
<circle cx="102" cy="168" r="4" fill="$A"/><circle cx="120" cy="168" r="4" fill="$A"/><circle cx="138" cy="168" r="4" fill="$A"/>
''', shadow=(120, 190, 66, 6), defs='<clipPath id="$P-k"><rect x="66" y="36" width="108" height="146"/></clipPath>')

card('tyre-shop', 'wipe-your-hands', '''
<path d="M150 50q18-6 34 0M162 38q10-4 22 0M56 194q-14 4-26 0" fill="none" stroke="#FFD27E" stroke-width="4"/>
<use href="#$P-h" transform="matrix(-1 0 0 1 240 56)"/>
<path d="M96 112l58 6l4 40q-8 10-16 0q-10 12-18 0q-10 12-18-2z" fill="#C9443A"/>
<path d="M99 124l57 6" stroke="#F1E7DA" stroke-width="3"/>
<use href="#$P-h"/>
''', shadow=(120, 196, 54, 6), defs='''
<g id="$P-h">
<path d="M28 74l56-6q16-4 32 0l54 4q20 2 20 16t-20 14l-38 4q8 10-2 16q-12 4-26-8l-20-6l-56-2z" fill="$A"/>
<path d="M140 80h32M140 88h38M140 96h34" stroke="#C4862A" stroke-width="2.5"/>
<path d="M94 72q14-4 28 0" stroke="#FFD27E" stroke-width="4"/>
<path d="M28 70h14v40H28z" fill="#C4862A"/>
</g>''')

card('tyre-shop', 'tread-mark', '''
<rect x="44" y="36" width="152" height="152" rx="12" fill="#22262D"/>
<rect x="56" y="48" width="128" height="128" rx="5" fill="none" stroke-width="18" stroke-dasharray="11 6" stroke-linecap="butt"/>
<rect x="56" y="48" width="128" height="128" rx="5" fill="none" stroke="#3B414B" stroke-width="14" stroke-dasharray="11 6" stroke-linecap="butt"/>
<path d="M48 176V50q0-10 10-10h128" fill="none" stroke="#5A6372" stroke-width="3"/>
<rect x="68" y="60" width="104" height="104" rx="3" fill="$A"/>
<rect x="72" y="64" width="96" height="96" fill="url(#$P-l)"/>
''', shadow=(120, 190, 80, 7), defs='''
<linearGradient id="$P-l" x2="1" y2="1"><stop offset="0" stop-color="#9AA6B8"/><stop offset=".6" stop-color="#4E5869"/><stop offset="1" stop-color="#363D49"/></linearGradient>''')


def main():
    cols = sys.argv[1:] or list(CARDS)
    total = 0
    for col in cols:
        os.makedirs(os.path.join(ART, col), exist_ok=True)
        for name, body, shadow, defs in CARDS.get(col, []):
            svg = frame(col, name, body, shadow, defs)
            path = os.path.join(ART, col, name + '.svg')
            with open(path, 'w') as f:
                f.write(svg)
            total += len(svg.encode())
            print(f'{len(svg.encode()):6d}  {col}/{name}.svg')
    print(f'{total:6d}  total')


if __name__ == '__main__':
    main()
