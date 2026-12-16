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
<circle cx="120" cy="106" r="40" fill="none" stroke-width="20" stroke-dasharray="4 27.4" stroke-dashoffset="-13.7"/>
<circle cx="120" cy="106" r="40" fill="none" stroke="#2E333B" stroke-width="15" stroke-dasharray="4 27.4" stroke-dashoffset="-13.7"/>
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
<circle cx="120" cy="130" r="22.5" fill="none" stroke-width="4" stroke-dasharray="4 3.1" stroke-linecap="butt"/>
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
<circle cx="120" cy="108" r="50" fill="none" stroke="#FFCF6E" stroke-width="100" stroke-dasharray="9.8 9.8" stroke-linecap="butt"/>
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
<path d="M188 92q10 12 0 26M202 98q8 10 0 18M46 100q-9 12 0 26" fill="none" stroke="#FFD27E" stroke-width="4"/>
<g transform="translate(8 0)">
<path d="M62 190V104q0-46 17-48q16 0 16 16v46l9-10q7-6 10 1l-13 38q-5 12-6 42z" fill="$A"/>
<path d="M70 64v34M78 60v38M86 62v36" stroke="#C4862A" stroke-width="2.5"/>
<path d="M66 106q0-30 4-40" stroke="#FFD27E" stroke-width="4"/>
<path d="M62 176h34v14H62z" fill="#C4862A"/>
</g>
<path d="M150 140l42 58h-34l-26-50z" fill="$A"/>
<path d="M160 152l26 38" stroke="#C4862A" stroke-width="4"/>
<path d="M62 112l48-10l34 16l-4 30l-8-6l-8 10l-8-10l-8 8l-6-12l-38 6z" fill="#C9443A"/>
<path d="M64 124l46-8l32 14" fill="none" stroke="#F1E7DA" stroke-width="3"/>
<path d="M80 138l24-4" stroke="#9C3029" stroke-width="3"/>
<rect x="130" y="106" width="42" height="44" rx="14" fill="$A"/>
<path d="M132 118h13M132 128h13M132 138h13" stroke="#C4862A" stroke-width="2.5"/>
<path d="M138 110q6-12 22-8l6 8z" fill="$A"/>
<path d="M150 106q8-2 14 2" stroke="#FFD27E" stroke-width="3"/>
''', shadow=(124, 196, 58, 6))

card('tyre-shop', 'tread-mark', '''
<rect x="44" y="36" width="152" height="152" rx="12" fill="#262A31"/>
<path d="M44 48q0-12 12-12h128q12 0 12 12v128q0 12-12 12H56q-12 0-12-12zM68 60v104h104V60z" fill="url(#$P-t)" fill-rule="evenodd" stroke="none"/>
<rect x="44" y="36" width="152" height="152" rx="12" fill="none"/>
<path d="M49 178V50q0-9 9-9h126" fill="none" stroke="#6A7484" stroke-width="3"/>
<rect x="66" y="58" width="108" height="108" rx="3" fill="$A"/>
<rect x="71" y="63" width="98" height="98" fill="url(#$P-l)"/>
''', shadow=(120, 190, 80, 7), defs='''
<pattern id="$P-t" width="16" height="13" patternUnits="userSpaceOnUse" x="40" y="36"><path d="M1 11l7-7l7 7" fill="none" stroke="#4E5664" stroke-width="5"/></pattern>
<linearGradient id="$P-l" x2="1" y2="1"><stop offset="0" stop-color="#9AA6B8"/><stop offset=".6" stop-color="#4E5869"/><stop offset="1" stop-color="#363D49"/></linearGradient>''')


# ---------------------------------------------------------------- diamond-nights
# coral #F07C6A/#C85848/#FFA08E; cream #F3E4C0/#D6C49A/#FFF6E0; gold $A/#D9A24A/#FFEBB8; teal #3FB39A/#2B8573/#74D8C0

card('diamond-nights', 'yard-chair', '''
<path d="M74 148h8v38h-8zM158 148h8v38h-8z" fill="#C85848"/>
<use href="#$P-s" transform="rotate(-26 120 150)"/>
<use href="#$P-s" transform="rotate(26 120 150)"/>
<use href="#$P-s" transform="rotate(-13 120 150)"/>
<use href="#$P-s" transform="rotate(13 120 150)"/>
<use href="#$P-s"/>
<path d="M64 122h112l6 14H58z" fill="#FFA08E"/>
<rect x="58" y="136" width="124" height="12" rx="3" fill="#F07C6A"/>
<path d="M50 116h12v74H50zM178 116h12v74h-12z" fill="#C85848"/>
<rect x="36" y="106" width="62" height="12" rx="4" fill="#F07C6A"/>
<rect x="142" y="106" width="62" height="12" rx="4" fill="#F07C6A"/>
<path d="M42 109h50M148 109h50" stroke="#FFA08E" stroke-width="2.5"/>
<path d="M172 90h16l-2 16h-12z" fill="$A"/>
<path d="M175 95v7" stroke="#FFEBB8" stroke-width="2.5"/>
''', shadow=(120, 192, 80, 7), defs='''
<g id="$P-s"><rect x="110" y="34" width="20" height="100" rx="10" fill="#F07C6A"/><path d="M116 44v70" stroke="#FFA08E" stroke-width="3"/></g>''')

card('diamond-nights', 'lawn-game-set', '''
<path d="M90 44h60l26 124H64z" fill="#D8A866"/>
<path d="M150 44l7 3l26 125v9l-7-3v-10z" fill="#B07A45"/>
<path d="M64 168h112v10H64z" fill="#9A6838"/>
<path d="M95 50L71 162" stroke="#F0C88A" stroke-width="4"/>
<path d="M120 100l26 32l-26 32l-26-32z" fill="#F07C6A"/>
<path d="M120 117l12 15l-12 15l-12-15z" fill="$A"/>
<ellipse cx="120" cy="72" rx="15" ry="9" fill="$D"/>
<use href="#$P-b" fill="$A" transform="translate(142 98) rotate(-14)"/>
<use href="#$P-b" fill="#F07C6A" transform="translate(194 182) rotate(10)"/>
<use href="#$P-b" fill="$A" transform="translate(46 184) rotate(-8)"/>
''', shadow=(120, 188, 88, 7), defs='''
<g id="$P-b"><rect x="-14" y="-10" width="28" height="20" rx="7"/><path d="M-9-5h18" stroke="#0F0B26" stroke-opacity=".45" stroke-width="2" stroke-dasharray="2 4"/></g>''')

card('diamond-nights', 'food-truck-menu-board', '''
<path d="M86 34L60 192M154 34l26 158" stroke-width="8"/>
<path d="M86 34L60 192M154 34l26 158" stroke="#8A5A30" stroke-width="4"/>
<path d="M82 34h76l16 152H66z" fill="#B07A45"/>
<path d="M86 40l-17 140" stroke="#D39C63" stroke-width="3"/>
<path d="M90 44h60l13 126H77z" fill="#262E38"/>
<path d="M98 72a22 18 0 0 0 44 0z" fill="$A"/>
<path d="M100 72q5-8 10 0q5-8 10 0q5-8 10 0q5-8 10 0" fill="none" stroke="#6CC46A" stroke-width="4"/>
<path d="M88 106h38M86 124h44M84 142h34M82 158h40" stroke="#EDEAF5" stroke-width="4" stroke-dasharray="9 5" stroke-opacity=".9"/>
<circle cx="146" cy="106" r="4.5" fill="$A"/><circle cx="148" cy="124" r="4.5" fill="$A"/><circle cx="150" cy="142" r="4.5" fill="$A"/><circle cx="152" cy="158" r="4.5" fill="$A"/>
<path d="M70 36q50 22 100 0" fill="none"/>
<use href="#$P-u" x="80" y="40"/><use href="#$P-u" x="100" y="44"/><use href="#$P-u" x="120" y="46"/><use href="#$P-u" x="140" y="44"/><use href="#$P-u" x="160" y="40"/>
''', shadow=(120, 190, 66, 7), defs='''
<g id="$P-u"><circle cy="5" r="5" fill="#FFD27A"/><circle cx="-1.5" cy="3.5" r="1.6" fill="#FFF6D8" stroke="none"/></g>''')

card('diamond-nights', 'picnic-lantern', '''
<path d="M96 82Q96 32 120 32T144 82" fill="none" stroke-width="6"/>
<path d="M96 82Q96 32 120 32T144 82" fill="none" stroke="#9AA3B5" stroke-width="2"/>
<path d="M100 86q-14 38 0 76h40q14-38 0-76z" fill="#FFE3A0"/>
<path d="M104 96q-6 26 0 54" stroke="#FFF8E6" stroke-width="5"/>
<path d="M120 100q14 20 7 32q-7 9-14 0q-7-12 7-32z" fill="$A"/>
<path d="M120 116q5 8 2 14q-2 3-4 0q-3-6 2-14z" fill="#FFF8E0" stroke="none"/>
<rect x="112" y="138" width="16" height="8" rx="2" fill="#9AA3B5"/>
<path d="M98 86v76M142 86v76" stroke-width="8"/>
<path d="M98 86v76M142 86v76" stroke="#3FB39A" stroke-width="4"/>
<path d="M96 86l8-18h32l8 18z" fill="#3FB39A"/>
<path d="M126 68h10l8 18h-10z" fill="#2B8573" stroke="none"/>
<rect x="111" y="58" width="18" height="10" rx="3" fill="#2B8573"/>
<rect x="88" y="156" width="64" height="9" rx="3" fill="#2B8573"/>
<path d="M88 164h64l5 24H83z" fill="#3FB39A"/>
<path d="M136 165h16l5 22h-16z" fill="#2B8573" stroke="none"/>
<path d="M92 170l-3 14" stroke="#74D8C0" stroke-width="4"/>
''', shadow=(120, 191, 52, 7))

card('diamond-nights', 'yard-string-light-canopy', '''
<ellipse cx="120" cy="80" rx="116" ry="70" fill="url(#$P-g)" stroke="none"/>
<rect x="34" y="40" width="12" height="150" rx="2" fill="#8A5A30"/>
<rect x="194" y="40" width="12" height="150" rx="2" fill="#8A5A30"/>
<path d="M38 46v140M198 46v140" stroke="#B07A45" stroke-width="3"/>
<path d="M40 44Q120 84 200 44M40 52Q120 124 200 52" fill="none"/>
<use href="#$P-b" transform="translate(66.7 49.6) scale(.7)"/><use href="#$P-b" transform="translate(93.3 52.9) scale(.7)"/><use href="#$P-b" transform="translate(120 54) scale(.7)"/>
<use href="#$P-b" transform="translate(146.7 52.9) scale(.7)"/><use href="#$P-b" transform="translate(173.3 49.6) scale(.7)"/>
<path d="M114 156h12v28h-12z" fill="#5A4A8E"/>
<ellipse cx="120" cy="186" rx="20" ry="5" fill="#4A3B7A"/>
<ellipse cx="120" cy="152" rx="38" ry="9" fill="#F3E4C0"/>
<path d="M104 134h8l-1 14h-6zM128 134h8l-1 14h-6z" fill="$A"/>
<use href="#$P-b" x="60" y="67.8"/><use href="#$P-b" x="80" y="79"/><use href="#$P-b" x="100" y="85.8"/><use href="#$P-b" x="120" y="88"/>
<use href="#$P-b" x="140" y="85.8"/><use href="#$P-b" x="160" y="79"/><use href="#$P-b" x="180" y="67.8"/>
''', shadow=(120, 190, 96, 7), defs='''
<radialGradient id="$P-g"><stop offset="0" stop-color="#FFD27A" stop-opacity=".5"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient>
<g id="$P-b"><path d="M0 0v3" stroke-width="3"/><circle cy="9" r="6.5" fill="#FFD27A"/><circle cx="-2" cy="7" r="2.2" fill="#FFF6D8" stroke="none"/></g>''')

card('diamond-nights', 'boulevard-beanie', '''
<rect x="68" y="184" width="104" height="7" rx="2" fill="#5A3A22"/>
<path d="M74 186q2-30 46-34q44 4 46 34z" fill="#B4AECB"/>
<path d="M106 132h28v26h-28z" fill="#9C95B8"/>
<ellipse cx="120" cy="100" rx="36" ry="44" fill="#B4AECB"/>
<path d="M150 84a36 44 0 0 1-14 50" fill="none" stroke="#8F88AA" stroke-width="8"/>
<path d="M82 98Q80 46 120 44Q160 46 158 98z" fill="#F0B84E"/>
<path d="M101 52q-7 24-5 46M120 44v54M139 52q7 24 5 46" fill="none" stroke="#C98E2E" stroke-width="2.5"/>
<path d="M90 84q0-22 14-32" fill="none" stroke="#FFD98A" stroke-width="5"/>
<rect x="78" y="88" width="84" height="22" rx="9" fill="#E3A63E"/>
<path d="M84 99h72" stroke="#C98E2E" stroke-width="14" stroke-dasharray="2 4" stroke-linecap="butt"/>
<path d="M120 89l10 10l-10 10l-10-10z" fill="#F3E4C0"/>
<path d="M120 94l5 5l-5 5l-5-5z" fill="#F07C6A" stroke="none"/>
<circle cx="120" cy="40" r="14" fill="#F07C6A"/>
<path d="M112 34l3 3M124 31l-2 4M117 46l2-3M128 42l-3-2" stroke="#FFA08E" stroke-width="2.5"/>
''', shadow=(120, 192, 56, 6))

card('diamond-nights', 'boulevard-varsity', '''
<path d="M62 86Q120 60 178 86" fill="none" stroke-width="12"/>
<path d="M62 86Q120 60 178 86" fill="none" stroke="#B07A45" stroke-width="8"/>
<path d="M76 84q-18 4-20 26l-6 60l18 4l6-60z" fill="#F3E4C0"/>
<path d="M164 84q18 4 20 26l6 60l-18 4l-6-60z" fill="#D6C49A"/>
<path d="M62 96l-6 62" stroke="#FFF6E0" stroke-width="4"/>
<path d="M50 162l18 4l-1 12l-18-4zM190 162l-18 4l1 12l18-4z" fill="#9E2B47"/>
<path d="M50 166l18 4M50 170l18 4M190 166l-18 4M190 170l-18 4" stroke="$A" stroke-width="1.5"/>
<path d="M100 76q20 12 40 0l24 8l2 80q-46 8-92 0l2-80z" fill="#9E2B47"/>
<path d="M152 80l12 4l2 80q-6 1-12 2z" fill="#7A1F36" stroke="none"/>
<path d="M82 92q4-8 14-12" stroke="#C2405F" stroke-width="4"/>
<path d="M74 160q46 8 92 0l1 12q-47 8-94 0z" fill="#9E2B47"/>
<path d="M74 164q46 8 92 0M74 168q46 8 92 0" fill="none" stroke="$A" stroke-width="2"/>
<path d="M100 76q20 14 40 0" fill="none" stroke-width="10"/>
<path d="M100 76q20 14 40 0" fill="none" stroke="#9E2B47" stroke-width="7"/>
<path d="M100 76q20 14 40 0" fill="none" stroke="$A" stroke-width="2"/>
<path d="M120 86v80" fill="none"/>
<circle cx="120" cy="98" r="3.5" fill="#F3E4C0"/><circle cx="120" cy="116" r="3.5" fill="#F3E4C0"/><circle cx="120" cy="134" r="3.5" fill="#F3E4C0"/><circle cx="120" cy="152" r="3.5" fill="#F3E4C0"/>
<path d="M98 96l16 18l-16 18l-16-18z" fill="#F3E4C0"/>
<path d="M98 103l10 11l-10 11l-10-11z" fill="$A"/>
<path d="M120 80V54a10 10 0 1 1 10-10" fill="none" stroke-width="7"/>
<path d="M120 80V54a10 10 0 1 1 10-10" fill="none" stroke="#9AA3B5" stroke-width="3"/>
''', shadow=(120, 194, 56, 7))

card('diamond-nights', 'last-call-on-the-boulevard', '''
<rect x="60" y="30" width="120" height="158" fill="#1A1338"/>
<g clip-path="url(#$P-k)" stroke="none">
<rect x="66" y="36" width="108" height="146" fill="#2B1F5C"/>
<circle cx="120" cy="84" r="40" fill="#3D2C78"/>
<rect x="66" y="156" width="108" height="26" fill="#160F33"/>
<circle cx="80" cy="66" r="1.8" fill="#F3E4C0"/><circle cx="156" cy="72" r="1.8" fill="#F3E4C0"/><circle cx="160" cy="118" r="1.8" fill="#F3E4C0"/><circle cx="78" cy="124" r="1.8" fill="#F3E4C0"/>
</g>
<rect x="66" y="36" width="108" height="146" fill="none"/>
<path d="M66 40q54 18 108 0" fill="none" stroke="#F3E4C0" stroke-width="1.5"/>
<circle cx="80" cy="48" r="4" fill="$A"/><circle cx="100" cy="53" r="4" fill="$A"/><circle cx="120" cy="55" r="4" fill="$A"/><circle cx="140" cy="53" r="4" fill="$A"/><circle cx="160" cy="48" r="4" fill="$A"/>
<circle cx="120" cy="88" r="24" fill="$A"/>
<path d="M104 78a18 18 0 0 1 10-8" fill="none" stroke="#FFEBB8" stroke-width="4"/>
<path d="M120 88V72M120 88l-8-14" stroke-width="3.5"/>
<path d="M66 156h108" stroke-width="2"/>
<path d="M104 116h32l-4 52h-24z" fill="#E89A3C"/>
<path d="M110 124l2 38" stroke="#FFC98A" stroke-width="3"/>
<path d="M102 118q0-10 9-8q4-7 11-3q7-5 12 1q6 0 6 10z" fill="#FFF6E6"/>
''', shadow=(120, 190, 66, 6), defs='<clipPath id="$P-k"><rect x="66" y="36" width="108" height="146"/></clipPath>')

card('diamond-nights', 'cheers', '''
<path d="M188 50l12-10M194 70h16M180 36l4-14" fill="none" stroke="#FFEBB8" stroke-width="4"/>
<g transform="rotate(-10 120 130)">
<path d="M94 200l8-76h28l-4 76z" fill="$A"/>
<path d="M104 130l-6 60" stroke="#FFEBB8" stroke-width="4"/>
<path d="M138 88q-16 0-16 20t16 20" fill="none" stroke-width="10"/>
<rect x="136" y="70" width="46" height="72" rx="7" fill="#EFEAFB"/>
<rect x="142" y="80" width="34" height="56" rx="3" fill="#E89A3C"/>
<path d="M149 88v38" stroke="#FFC98A" stroke-width="4"/>
<path d="M134 76q-2-14 12-12q6-10 18-4q10-6 18 4q8 4 2 12z" fill="#FFF6E6"/>
<rect x="96" y="84" width="44" height="48" rx="15" fill="$A"/>
<path d="M126 96h13M126 107h14M126 118h13" stroke="#D9A24A" stroke-width="2.5"/>
<path d="M100 92q4-14 20-12q10 2 12 10z" fill="$A"/>
<path d="M104 90q4-6 12-6" stroke="#FFEBB8" stroke-width="3"/>
</g>
''', shadow=(120, 196, 46, 6))

card('diamond-nights', 'bulb-marquee', '''
<rect x="40" y="32" width="160" height="160" rx="12" fill="#B23A55"/>
<path d="M44 182V46q0-10 10-10h134" fill="none" stroke="#D9566F" stroke-width="3"/>
<path d="M196 46v134q0 8-8 8H54" fill="none" stroke="#8A2A40" stroke-width="4"/>
<rect x="63" y="55" width="114" height="114" rx="3" fill="$A"/>
<rect x="67" y="59" width="106" height="106" fill="url(#$P-l)"/>
<rect x="53.5" y="45.5" width="133" height="133" fill="none" stroke-width="15" stroke-dasharray="0 19"/>
<rect x="53.5" y="45.5" width="133" height="133" fill="none" stroke="$A" stroke-width="11" stroke-dasharray="0 19"/>
<rect x="52" y="44" width="133" height="133" fill="none" stroke="#FFF6D8" stroke-width="4" stroke-dasharray="0 19"/>
''', shadow=(120, 193, 84, 7), defs='''
<linearGradient id="$P-l" x2="1" y2="1"><stop offset="0" stop-color="#F6DDB0"/><stop offset=".55" stop-color="#9A7AB8"/><stop offset="1" stop-color="#55408C"/></linearGradient>''')


# ---------------------------------------------------------------- game-night
# mint $A/#3BB89A/#A6F5E0; coral #E8574A/#B8402F/#FF8070; cream #F2EBDD/#D2C8B4; navy #1E3550; wood #A66B3C/#7E4E28/#C98C58

card('game-night', 'team-pennant', '''
<ellipse cx="62" cy="186" rx="22" ry="6" fill="#7E4E28"/>
<path d="M58 40h8v144h-8z" fill="#A66B3C"/>
<path d="M60 44v136" stroke="#C98C58" stroke-width="2"/>
<circle cx="62" cy="36" r="7" fill="$A"/>
<path d="M66 44q70 14 134 36q-64 16-134 38z" fill="#E8574A"/>
<path d="M80 104l120-24q-64 16-134 38v-10z" fill="#B8402F" stroke="none"/>
<path d="M82 52q60 12 104 26" fill="none" stroke="#FF8070" stroke-width="3"/>
<path d="M66 44l16 4v65l-16 5z" fill="#F2EBDD"/>
<path d="M124 63l4.1 11.3l12.1.4l-9.5 7.5l3.3 11.6l-10-6.8l-10 6.8l3.3-11.6l-9.5-7.5l12.1-.4z" fill="$A"/>
<path d="M150 70l26 8M150 92l26-10" fill="none" stroke="$A" stroke-width="4"/>
<circle cx="74" cy="58" r="2.5" fill="$D"/><circle cx="74" cy="81" r="2.5" fill="$D"/><circle cx="74" cy="104" r="2.5" fill="$D"/>
''', shadow=(80, 189, 44, 6))

card('game-night', 'booth-cushion', '''
<rect x="40" y="172" width="160" height="16" rx="2" fill="#7E4E28"/>
<path d="M46 176h148" stroke="#A66B3C" stroke-width="3"/>
<rect x="44" y="46" width="152" height="88" rx="16" fill="#E8574A"/>
<path d="M74 54v72M105 52v76M135 52v76M166 54v72" stroke="#B8402F" stroke-width="3"/>
<path d="M54 62v52M83 58v60M114 58v60M144 58v60M174 62v52" stroke="#FF8070" stroke-width="4"/>
<circle cx="74" cy="90" r="3.5" fill="$D"/><circle cx="105" cy="90" r="3.5" fill="$D"/><circle cx="135" cy="90" r="3.5" fill="$D"/><circle cx="166" cy="90" r="3.5" fill="$D"/>
<path d="M60 47h120" stroke-width="7"/><path d="M60 47h120" stroke="$A" stroke-width="4"/>
<path d="M46 128h148l12 18H34z" fill="#FF8070"/>
<path d="M60 134h120" stroke="#FFB0A4" stroke-width="3"/>
<rect x="34" y="144" width="172" height="32" rx="8" fill="#E8574A"/>
<path d="M42 168h156" stroke="#B8402F" stroke-width="5"/>
<path d="M34 146h172" stroke-width="7"/><path d="M34 146h172" stroke="$A" stroke-width="4"/>
''', shadow=(120, 190, 88, 7))

card('game-night', 'dartboard-cabinet', '''
<path d="M80 40H42l-6 6v116l6 6h38z" fill="#7E4E28"/>
<path d="M160 40h38l6 6v116l-6 6h-38z" fill="#7E4E28"/>
<rect x="46" y="50" width="28" height="108" rx="2" fill="#243833"/>
<rect x="166" y="50" width="28" height="108" rx="2" fill="#243833"/>
<path d="M52 60v14M57 60v14M62 60v14M67 60v14M49 70l21-6M52 86v14M57 86v14M172 60v14M177 60v14M182 60v14M187 60v14M169 70l21-6M172 86v14" stroke="#EAF2EE" stroke-width="2.5"/>
<rect x="80" y="36" width="80" height="140" rx="4" fill="#A66B3C"/>
<path d="M84 172V42h72" fill="none" stroke="#C98C58" stroke-width="3"/>
<rect x="86" y="44" width="68" height="104" fill="#1E3550"/>
<circle cx="120" cy="96" r="32" fill="#14202A"/>
<circle cx="120" cy="96" r="13.1" fill="none" stroke="#F2EBDD" stroke-width="26.2" stroke-dasharray="4.1 4.1" stroke-linecap="butt" transform="rotate(-9 120 96)"/>
<circle cx="120" cy="96" r="26" fill="none" stroke="$A" stroke-width="4"/>
<circle cx="120" cy="96" r="26.1" fill="none" stroke="#E8574A" stroke-width="4" stroke-dasharray="8.2 8.2" stroke-linecap="butt" transform="rotate(-9 120 96)"/>
<circle cx="120" cy="96" r="16" fill="none" stroke="$A" stroke-width="3"/>
<circle cx="120" cy="96" r="15.9" fill="none" stroke="#E8574A" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="butt" transform="rotate(-9 120 96)"/>
<circle cx="120" cy="96" r="26" fill="none"/>
<circle cx="120" cy="96" r="5" fill="$A"/><circle cx="120" cy="96" r="2.5" fill="#E8574A" stroke="none"/>
<path d="M126 88l20-18" stroke-width="3"/>
<path d="M146 70l4-10l2 8l8 2l-10 4z" fill="$A"/>
<rect x="86" y="152" width="68" height="20" rx="2" fill="#7E4E28"/>
<path d="M98 162h20" stroke="#EAF2EE" stroke-width="5"/>
''', shadow=(120, 192, 74, 6))

card('game-night', 'scoreboard-clock', '''
<path d="M66 148l-8 42M174 148l8 42" stroke-width="8"/>
<path d="M66 148l-8 42M174 148l8 42" stroke="#3E5C70" stroke-width="4"/>
<rect x="38" y="70" width="164" height="84" rx="8" fill="#16324A"/>
<path d="M42 148V78q0-4 4-4h40" fill="none" stroke="#2E5674" stroke-width="3"/>
<rect x="38" y="70" width="164" height="84" rx="8" fill="none"/>
<rect x="50" y="102" width="52" height="42" rx="3" fill="#0B1C28"/>
<rect x="138" y="102" width="52" height="42" rx="3" fill="#0B1C28"/>
<path d="M66 110h20v12H66v12h20M164 110v24M158 115l6-5" fill="none" stroke-width="8"/>
<path d="M66 110h20v12H66v12h20M164 110v24M158 115l6-5" fill="none" stroke="$A" stroke-width="5"/>
<circle cx="120" cy="114" r="3.5" fill="#E8574A"/><circle cx="120" cy="130" r="3.5" fill="#E8574A"/>
<circle cx="64" cy="88" r="4" fill="#E8574A"/><circle cx="176" cy="88" r="4" fill="#E8574A"/>
<circle cx="120" cy="66" r="32" fill="$A"/>
<circle cx="120" cy="66" r="25" fill="#F2EBDD"/>
<path d="M102 56a22 22 0 0 1 14-12" fill="none" stroke="#fff" stroke-width="3"/>
<path d="M120 45v5M141 66h-5M120 87v-5M99 66h5" stroke-width="3"/>
<path d="M120 66V50M120 66l11 7" stroke-width="4"/>
<circle cx="120" cy="66" r="3" fill="$D"/>
''', shadow=(120, 192, 76, 6))

card('game-night', 'corner-jukebox', '''
<ellipse cx="120" cy="84" rx="96" ry="76" fill="url(#$P-g)" stroke="none"/>
<path d="M56 190V96q0-66 64-66t64 66v94z" fill="#7E4E28"/>
<path d="M62 186V98q0-60 58-62" fill="none" stroke="#A66B3C" stroke-width="4"/>
<path d="M70 190V98q0-50 50-50t50 50v92" fill="none" stroke-width="11"/>
<path d="M70 190V98q0-50 50-50t50 50v92" fill="none" stroke="$A" stroke-width="7"/>
<path d="M70 190V98q0-50 50-50t50 50v92" fill="none" stroke="#E6FFF8" stroke-width="2"/>
<path d="M84 124V100q0-36 36-36t36 36v24z" fill="#E8574A"/>
<path d="M90 124V102q0-30 30-30t30 30v22z" fill="#0F2C3A"/>
<ellipse cx="120" cy="112" rx="24" ry="8" fill="#14202A"/>
<ellipse cx="120" cy="110" rx="24" ry="8" fill="#2A3A44"/>
<ellipse cx="120" cy="110" rx="7" ry="2.5" fill="#E8574A"/>
<path d="M98 88q8-12 22-14" fill="none" stroke="#5E8496" stroke-width="3"/>
<rect x="84" y="128" width="72" height="12" rx="2" fill="#F2EBDD"/>
<path d="M90 134h60" stroke="#D2C8B4" stroke-width="6" stroke-dasharray="4 4" stroke-linecap="butt"/>
<rect x="84" y="146" width="72" height="34" rx="4" fill="#14202A"/>
<path d="M92 163h56" stroke="#3BB89A" stroke-width="24" stroke-dasharray="3 5" stroke-linecap="butt"/>
<rect x="50" y="182" width="140" height="10" rx="3" fill="#5A3820"/>
''', shadow=(120, 193, 76, 7), defs='''
<radialGradient id="$P-g"><stop offset="0" stop-color="#5EE3C1" stop-opacity=".5"/><stop offset="1" stop-color="#5EE3C1" stop-opacity="0"/></radialGradient>''')

card('game-night', 'house-jersey', '''
<path d="M62 84Q120 58 178 84" fill="none" stroke-width="12"/>
<path d="M62 84Q120 58 178 84" fill="none" stroke="#A66B3C" stroke-width="8"/>
<use href="#$P-s" fill="$A"/>
<g clip-path="url(#$P-k)" stroke="none">
<path d="M40 100h160v16H40zM40 132h160v16H40zM40 164h160v16H40z" fill="#1E3550"/>
<path d="M152 70h50v130h-50z" fill="$D" opacity=".22"/>
<path d="M40 96l20-24l8 8l-20 24z" fill="#1E3550"/><path d="M200 96l-20-24l-8 8l20 24z" fill="#1E3550"/>
</g>
<use href="#$P-s" fill="none"/>
<path d="M78 86l16-6" stroke="#A6F5E0" stroke-width="4"/>
<path d="M100 74l20 22l20-22" fill="none" stroke-width="8"/>
<path d="M100 74l20 22l20-22" fill="none" stroke="#F2EBDD" stroke-width="4"/>
<path d="M136 104h20v10q0 10-10 14q-10-4-10-14z" fill="#F2EBDD"/>
<path d="M146 108v14" stroke="#E8574A" stroke-width="4"/>
<path d="M120 76V52a10 10 0 1 1 10-10" fill="none" stroke-width="7"/>
<path d="M120 76V52a10 10 0 1 1 10-10" fill="none" stroke="#B5C3CC" stroke-width="3"/>
''', shadow=(120, 196, 50, 7), defs='''
<path id="$P-s" d="M100 74l20 22l20-22l28 6l30 26l-16 20l-14-10v70q-48 6-96 0v-70l-14 10l-16-20l30-26z"/>
<clipPath id="$P-k"><use href="#$P-s"/></clipPath>''')

card('game-night', 'match-night-track-top', '''
<ellipse cx="120" cy="190" rx="28" ry="6" fill="#14202A"/>
<rect x="116" y="150" width="8" height="38" fill="#3E5C70"/>
<path d="M108 66V50h24v16z" fill="#8A97A0"/>
<ellipse cx="120" cy="50" rx="12" ry="4" fill="#A9B4BC"/>
<path d="M80 72q-16 4-18 24l-6 62l18 2l4-56z" fill="#FF8070"/>
<path d="M160 72q16 4 18 24l6 62l-18 2l-4-56z" fill="#B8402F"/>
<path d="M68 82q-4 6-5 16l-5 58M74 82q-4 6-5 16l-5 58M172 82q4 6 5 16l5 58M166 82q4 6 5 16l5 58" fill="none" stroke="#F2EBDD" stroke-width="3"/>
<path d="M56 152l18 2v10l-18-2zM184 152l-18 2v10l18-2z" fill="#1E3550"/>
<path d="M106 64q14 6 28 0l26 8q6 4 6 18l-2 66q-44 8-88 0l-2-66q0-14 6-18z" fill="#E8574A"/>
<path d="M152 74l8-2q6 4 6 18l-2 66q-6 2-12 2z" fill="#B8402F" stroke="none"/>
<path d="M80 72l26-8q14 6 28 0l26 8l-2 18q-38 8-76 0z" fill="#1E3550"/>
<path d="M86 80q8-6 18-8" stroke="#3A5A80" stroke-width="4"/>
<path d="M78 150q42 8 84 0l1 12q-43 8-86 0z" fill="#1E3550"/>
<path d="M120 70v94" stroke-width="5"/>
<path d="M120 70v94" stroke="#F2EBDD" stroke-width="2"/>
<path d="M104 62q16 8 32 0l2 10q-18 8-36 0z" fill="#1E3550"/>
<path d="M103 71q17 8 34 0" fill="none" stroke="$A" stroke-width="2.5"/>
<rect x="115" y="78" width="10" height="16" rx="3" fill="$A"/>
''', shadow=(120, 194, 40, 6))

card('game-night', 'full-time', '''
<rect x="60" y="30" width="120" height="158" fill="#0E2230"/>
<g clip-path="url(#$P-k)" stroke="none">
<rect x="66" y="36" width="108" height="146" fill="#16324A"/>
<path d="M60 36l60 76l-10 10zM180 36l-60 76l10 10z" fill="#A6F5E0" opacity=".22"/>
<path d="M66 142q54-14 108 0v40H66z" fill="#2F8A5A"/>
<path d="M66 162q54-12 108 0" fill="none" stroke="#F2EBDD" stroke-width="2"/>
<path d="M98 182q22-16 44 0" fill="none" stroke="#F2EBDD" stroke-width="2"/>
<circle cx="74" cy="44" r="5" fill="#F2EBDD"/><circle cx="166" cy="44" r="5" fill="#F2EBDD"/>
</g>
<rect x="66" y="36" width="108" height="146" fill="none"/>
<text x="120" y="84" font-family="system-ui, sans-serif" font-weight="800" font-size="34" text-anchor="middle" fill="#F2EBDD" stroke="none">FT</text>
<circle cx="120" cy="120" r="20" fill="#F2EBDD"/>
<path d="M120 112l7.6 5.5l-2.9 9h-9.4l-2.9-9z" fill="$A"/>
<path d="M120 100v12M127.6 117.5l11-4M124.7 126.5l6 9M115.3 126.5l-6 9M112.4 117.5l-11-4" stroke-width="2"/>
<path d="M106 106a18 18 0 0 1 10-5" fill="none" stroke="#fff" stroke-width="3"/>
''', shadow=(120, 190, 66, 6), defs='<clipPath id="$P-k"><rect x="66" y="36" width="108" height="146"/></clipPath>')

card('game-night', 'clap', '''
<path d="M120 36v16M102 42l6 12M138 42l-6 12" fill="none" stroke="#A6F5E0" stroke-width="4"/>
<use href="#$P-h"/>
<use href="#$P-h" transform="matrix(-1 0 0 1 240 0)"/>
''', shadow=(120, 194, 60, 6), defs='''
<g id="$P-h" transform="rotate(9 80 190)">
<path d="M62 190V104q0-46 17-48q16 0 16 16v46l9-10q7-6 10 1l-13 38q-5 12-6 42z" fill="#5EE3C1"/>
<path d="M70 64v34M78 60v38M86 62v36" stroke="#3BB89A" stroke-width="2.5"/>
<path d="M66 108q0-30 4-40" stroke="#A6F5E0" stroke-width="4"/>
<path d="M62 176h34v14H62z" fill="#3BB89A"/>
</g>''')

card('game-night', 'chalk-score', '''
<rect x="40" y="32" width="160" height="156" rx="8" fill="#A66B3C"/>
<path d="M44 182V42q0-6 6-6h144" fill="none" stroke="#C98C58" stroke-width="3"/>
<rect x="50" y="42" width="140" height="136" rx="3" fill="#243833"/>
<path d="M60 46v14M66 46v14M72 46v14M78 46v14M56 56l26-8M94 46v14M100 46v14M106 46v14M112 46v14M90 56l26-8M128 46v14M134 46v14M140 46v14
M60 162v12M66 162v12M72 162v12M78 162v12M56 171l26-8M94 162v12M100 162v12M56 96l8 8M64 96l-8 8M176 96l8 8M184 96l-8 8M180 134l4 6l-8-2l8-2l-4 6" fill="none" stroke="#EAF2EE" stroke-width="2.5" stroke-opacity=".9"/>
<rect x="70" y="64" width="100" height="94" rx="2" fill="#C98C58"/>
<rect x="76" y="70" width="88" height="82" fill="url(#$P-l)"/>
<path d="M50 188h140v6H50z" fill="#7E4E28"/>
<path d="M136 186h18" stroke-width="5"/><path d="M136 186h18" stroke="#EAF2EE" stroke-width="3"/>
''', shadow=(120, 196, 80, 6), defs='''
<linearGradient id="$P-l" x2="1" y2="1"><stop offset="0" stop-color="#C8F3E6"/><stop offset=".55" stop-color="#5E9AA6"/><stop offset="1" stop-color="#2A5566"/></linearGradient>''')


# ---------------------------------------------------------------- coast-patrol
# red $A/#C93F4C/#FF8E98; blue #5AB0FF/#3A84CC/#9AD0FF; charcoal #253247/#1B2638/#3A4A66; steel #8C9AAE/#5E6B80/#C3CEDC
# cone orange #F47A2A/#C85A1A/#FFA25E; leather #B8733E/#8E5428/#D9955C; walnut #7A4A2A/#5A341C/#9A6440; brass #E6B85C/#B88A34

card('coast-patrol', 'scanner-radio', '''
<path d="M174 94l22-62" stroke-width="7"/><path d="M174 94l22-62" stroke="#8C9AAE" stroke-width="3"/>
<circle cx="196" cy="31" r="5" fill="#5E6B80"/>
<path d="M56 174h20v8H56zM164 174h20v8h-20z" fill="#1B2638"/>
<rect x="44" y="90" width="152" height="88" rx="10" fill="#3A4A66"/>
<path d="M50 168V100q0-6 6-6h130" fill="none" stroke="#5A6C8C" stroke-width="3"/>
<path d="M188 98v70q0 4-4 4H52" fill="none" stroke="#253247" stroke-width="4"/>
<rect x="56" y="102" width="96" height="34" rx="4" fill="#1B2638"/>
<rect x="61" y="107" width="86" height="24" rx="2" fill="#8FD0FF"/>
<path d="M68 126v-6M75 126v-9M82 126v-13M89 126v-16" stroke="#1B3A5C" stroke-width="4" stroke-linecap="butt"/>
<path d="M98 120q5-10 10 0t10 0t10 0t10 0" fill="none" stroke="#1B3A5C" stroke-width="2.5"/>
<rect x="56" y="144" width="96" height="24" rx="3" fill="#253247"/>
<path d="M62 156h84" stroke="#0E1626" stroke-width="16" stroke-dasharray="3 4" stroke-linecap="butt"/>
<circle cx="174" cy="114" r="12" fill="#8C9AAE"/><circle cx="174" cy="114" r="5" fill="#C3CEDC"/>
<path d="M174 114l6-7" stroke-width="3"/>
<circle cx="164" cy="152" r="5" fill="$A"/><circle cx="182" cy="152" r="5" fill="#5AB0FF"/>
<circle cx="162.5" cy="150.5" r="1.6" fill="#FFD3D7" stroke="none"/><circle cx="180.5" cy="150.5" r="1.6" fill="#DDEFFF" stroke="none"/>
''', shadow=(120, 186, 84, 7))

card('coast-patrol', 'cone-stack', '''
<use href="#$P-c"/>
<use href="#$P-c" y="-14"/>
<use href="#$P-c" y="-28"/>
<path d="M106 100h28l3.3 12H102.7zM98.5 128h43l3.8 14h-50.6z" transform="translate(0 -28)" fill="#EEF1F5"/>
<path d="M130 72h4l3.3 12h-5zM139 100h2.5l3.8 14h-4z" fill="#B9C6D6" stroke="none"/>
''', shadow=(120, 190, 72, 7), defs='''
<g id="$P-c"><rect x="58" y="178" width="124" height="10" rx="3" fill="#C85A1A"/>
<path d="M84 180L114 68q6-6 12 0l30 112z" fill="#F47A2A"/>
<path d="M138 180L123 68q2-2 3 0l30 112z" fill="#C85A1A" stroke="none"/>
<path d="M90 170L112 86" stroke="#FFA25E" stroke-width="4"/></g>''')

card('coast-patrol', 'heat-plaque', '''
<path d="M150 160l18 30" stroke-width="7"/><path d="M150 160l18 30" stroke="#5A341C" stroke-width="3"/>
<rect x="56" y="38" width="128" height="140" rx="10" fill="#7A4A2A"/>
<path d="M60 170V48q0-6 6-6h108" fill="none" stroke="#9A6440" stroke-width="3"/>
<path d="M180 46v122q0 6-6 6H64" fill="none" stroke="#5A341C" stroke-width="4"/>
<rect x="70" y="52" width="100" height="112" rx="4" fill="#E6B85C"/>
<path d="M74 160V58h92" fill="none" stroke="#F8DC9A" stroke-width="2.5"/>
<rect x="96" y="64" width="48" height="14" rx="6" fill="$D"/>
<rect x="99" y="67" width="20" height="8" rx="3" fill="$A" stroke="none"/><rect x="121" y="67" width="20" height="8" rx="3" fill="#5AB0FF" stroke="none"/>
<path d="M76 120l6-30h12l-6 30zM94 120l6-30h12l-6 30zM112 120l6-30h12l-6 30zM130 120l6-30h12l-6 30z" fill="$A"/>
<path d="M83 96l-3 14M101 96l-3 14M119 96l-3 14M137 96l-3 14" stroke="#FF8E98" stroke-width="2.5"/>
<path d="M148 120l6-30h12l-6 30z" fill="#C99A44"/>
<path d="M92 136h56M100 146h40" stroke="#B88A34" stroke-width="4"/>
<circle cx="78" cy="60" r="2.5" fill="#B88A34"/><circle cx="162" cy="60" r="2.5" fill="#B88A34"/><circle cx="78" cy="156" r="2.5" fill="#B88A34"/><circle cx="162" cy="156" r="2.5" fill="#B88A34"/>
''', shadow=(124, 190, 70, 7))

card('coast-patrol', 'route-map-board', '''
<path d="M120 44v146" stroke-width="7"/><path d="M120 44v146" stroke="#5A341C" stroke-width="3"/>
<path d="M84 40L64 192M156 40l20 152" stroke-width="8"/>
<path d="M84 40L64 192M156 40l20 152" stroke="#9A6440" stroke-width="4"/>
<rect x="44" y="36" width="152" height="112" rx="4" fill="#7A4A2A"/>
<rect x="52" y="44" width="136" height="96" fill="#DCE6EF"/>
<g clip-path="url(#$P-k)" stroke="none">
<path d="M52 104q20 4 30 20q10 14 6 24H52z" fill="#7FB4E0"/>
<path d="M52 66q60 6 136-6M88 44q10 50 50 96" fill="none" stroke="#F0B04A" stroke-width="7"/>
<path d="M60 128q40-30 128-24M150 44q-6 30 10 96" fill="none" stroke="#A9B8C8" stroke-width="4"/>
</g>
<path d="M100 72l40 36l28-38" fill="none" stroke="$A" stroke-width="2.5" stroke-dasharray="5 4"/>
<path d="M108 82h28v14q0 10-14 16q-14-6-14-16z" fill="#2F6FC0"/>
<text x="122" y="99" font-family="system-ui, sans-serif" font-weight="800" font-size="14" text-anchor="middle" fill="#fff" stroke="none">57</text>
<circle cx="100" cy="72" r="5" fill="$A"/><circle cx="140" cy="108" r="5" fill="#5AB0FF"/><circle cx="168" cy="70" r="5" fill="$A"/>
<rect x="40" y="146" width="160" height="9" rx="2" fill="#9A6440"/>
''', shadow=(120, 192, 70, 6), defs='<clipPath id="$P-k"><rect x="52" y="44" width="136" height="96"/></clipPath>')

card('coast-patrol', 'heat-5-wall', '''
<ellipse cx="120" cy="56" rx="116" ry="64" fill="url(#$P-g)" stroke="none"/>
<path d="M56 170v20M184 170v20" stroke-width="8"/><path d="M56 170v20M184 170v20" stroke="#5E6B80" stroke-width="4"/>
<rect x="40" y="160" width="160" height="14" rx="3" fill="#3A4A66"/>
<rect x="34" y="50" width="172" height="112" rx="10" fill="#1B2638"/>
<path d="M38 156V60q0-6 6-6h154" fill="none" stroke="#3A4A66" stroke-width="3"/>
<rect x="70" y="34" width="100" height="18" rx="7" fill="#253247"/>
<rect x="76" y="38" width="40" height="10" rx="4" fill="$A"/>
<rect x="124" y="38" width="40" height="10" rx="4" fill="#5AB0FF"/>
<path d="M80 41h12M128 41h12" stroke="#fff" stroke-width="2.5" stroke-opacity=".8"/>
<text x="74" y="136" font-family="system-ui, sans-serif" font-weight="800" font-size="72" text-anchor="middle" fill="$A" stroke="$D" stroke-width="3" paint-order="stroke">5</text>
<path d="M46 156l3-10h8l-3 10zM58 156l3-10h8l-3 10zM70 156l3-10h8l-3 10zM82 156l3-10h8l-3 10zM94 156l3-10h8l-3 10z" fill="$A" stroke-width="1.5"/>
<rect x="112" y="66" width="82" height="20" rx="3" fill="#2E3D55"/>
<rect x="112" y="96" width="82" height="20" rx="3" fill="#2E3D55"/>
<rect x="112" y="126" width="82" height="20" rx="3" fill="#2E3D55"/>
<circle cx="123" cy="76" r="5.5" fill="#F2C14E"/><circle cx="123" cy="106" r="5.5" fill="#C3CEDC"/><circle cx="123" cy="136" r="5.5" fill="#C98A4E"/>
<path d="M134 76h50M134 106h40M134 136h30" stroke="#8FB6E8" stroke-width="4"/>
''', shadow=(120, 192, 86, 6), defs='''
<radialGradient id="$P-g"><stop offset="0" stop-color="#FF5A68" stop-opacity=".55"/><stop offset="1" stop-color="#FF5A68" stop-opacity="0"/></radialGradient>''')

card('coast-patrol', 'driving-gloves', '''
<path d="M120 62V48a10 10 0 1 1 10-10" fill="none" stroke-width="7"/>
<path d="M120 62V48a10 10 0 1 1 10-10" fill="none" stroke="#8C9AAE" stroke-width="3"/>
<rect x="44" y="60" width="152" height="9" rx="3" fill="#9A6440"/>
<use href="#$P-g"/>
<use href="#$P-g" transform="matrix(-1 0 0 1 240 0)"/>
''', shadow=(120, 194, 70, 6), defs='''
<g id="$P-g">
<path d="M60 128h11v46q0 5-5.5 5T60 174zM72.5 128h11v54q0 5-5.5 5t-5.5-5zM85 128h11v54q0 5-5.5 5t-5.5-5zM97.5 128h10v44q0 5-5 5t-5-5z" fill="#B8733E"/>
<path d="M65.5 146v24M78 146v30M90.5 146v30M102.5 146v20" stroke="#5A341C" stroke-width="2" stroke-dasharray="0 5"/>
<path d="M102 104q16 4 18 22q0 14-6 18q-6 2-8-6l-2-14z" fill="#8E5428"/>
<rect x="58" y="94" width="52" height="46" rx="10" fill="#B8733E"/>
<circle cx="66" cy="132" r="3.5" fill="#3A2414"/><circle cx="78" cy="132" r="3.5" fill="#3A2414"/><circle cx="90" cy="132" r="3.5" fill="#3A2414"/><circle cx="102" cy="132" r="3.5" fill="#3A2414"/>
<path d="M74 108h22" stroke="#8E5428" stroke-width="3"/>
<path d="M64 132V102" stroke="#D9955C" stroke-width="4"/>
<rect x="58" y="72" width="52" height="26" rx="4" fill="#8E5428"/>
<path d="M58 86h52" stroke-width="7"/><path d="M58 86h52" stroke="#5AB0FF" stroke-width="4"/>
<circle cx="100" cy="86" r="3.5" fill="#C3CEDC"/>
<rect x="76" y="64" width="16" height="14" rx="2" fill="#C3CEDC"/>
</g>''')

card('coast-patrol', 'night-run-jacket', '''
<ellipse cx="120" cy="190" rx="28" ry="6" fill="#1B2638"/>
<rect x="116" y="150" width="8" height="38" fill="#5E6B80"/>
<path d="M80 72q-16 4-18 24l-6 64l18 2l4-58z" fill="#4C5D7E"/>
<path d="M160 72q16 4 18 24l6 64l-18 2l-4-58z" fill="#24304A"/>
<path d="M59 124l17 1l-1 10l-17-1zM181 124l-17 1l1 10l17-1z" fill="#DDE6F0"/>
<path d="M56 152l18 2v8l-18-2zM184 152l-18 2v8l18-2z" fill="#1B2638"/>
<use href="#$P-b" fill="#34425E"/>
<g clip-path="url(#$P-k)" stroke="none">
<path d="M152 60h20v110h-20z" fill="#24304A"/>
<path d="M60 108h120v10H60z" fill="#DDE6F0"/>
<path d="M60 144h120v6H60z" fill="#DDE6F0"/>
</g>
<use href="#$P-b" fill="none"/>
<path d="M60 108h120M60 118h120M60 144h120M60 150h120" fill="none" stroke-width="1.5" clip-path="url(#$P-k)"/>
<path d="M80 72l26-8M160 72l-26-8" fill="none" stroke="$A" stroke-width="3"/>
<path d="M86 80q8-6 18-8" stroke="#5E719A" stroke-width="4"/>
<path d="M120 66v96" stroke-width="5"/><path d="M120 66v96" stroke="#C3CEDC" stroke-width="2"/>
<path d="M104 58l2-12h28l2 12q-16 10-32 0z" fill="#34425E"/>
<path d="M106 52q14 6 28 0" fill="none" stroke="$A" stroke-width="3"/>
<rect x="115" y="70" width="10" height="14" rx="3" fill="$A"/>
<circle cx="146" cy="94" r="5" fill="$A"/><circle cx="144.5" cy="92.5" r="1.6" fill="#FFD3D7" stroke="none"/>
''', shadow=(120, 194, 40, 6), defs='''
<path id="$P-b" d="M106 64q14 6 28 0l26 8q6 4 6 18l-2 68q-44 8-88 0l-2-68q0-14 6-18z"/>
<clipPath id="$P-k"><use href="#$P-b"/></clipPath>''')

card('coast-patrol', 'heat-5', '''
<rect x="60" y="30" width="120" height="158" fill="#0E1626"/>
<g clip-path="url(#$P-k)" stroke="none">
<rect x="66" y="36" width="108" height="146" fill="#14244A"/>
<path d="M66 36h27v10H66z M120 36h27v10h-27z" fill="$A"/>
<path d="M93 36h27v10H93z M147 36h27v10h-27z" fill="#5AB0FF"/>
<path d="M112 116h16l50 66H62z" fill="#2A3550"/>
<path d="M120 122v8M120 140v12M120 162v16" stroke="#EEF1F5" stroke-width="3"/>
</g>
<rect x="66" y="36" width="108" height="146" fill="none"/>
<path d="M66 46h108" stroke-width="1.5"/>
<path d="M108 118L70 142M106 124L76 168" stroke="$A" stroke-width="5"/>
<path d="M132 118l38 24M134 124l30 44" stroke="#5AB0FF" stroke-width="5"/>
<path d="M66 116h108" stroke="#3A4A66" stroke-width="2"/>
<text x="120" y="106" font-family="system-ui, sans-serif" font-weight="800" font-size="60" text-anchor="middle" fill="#EEF1F5" stroke="$D" stroke-width="3" paint-order="stroke">5</text>
''', shadow=(120, 190, 66, 6), defs='<clipPath id="$P-k"><rect x="66" y="36" width="108" height="146"/></clipPath>')

card('coast-patrol', 'headlight-flash', '''
<path d="M58 66L44 54M120 34V18M182 66l14-12" fill="none" stroke="#5AB0FF" stroke-width="5"/>
<path d="M68 48l-6-8M172 48l6-8" fill="none" stroke="#9AD0FF" stroke-width="3"/>
<rect x="100" y="150" width="40" height="48" fill="$A"/>
<rect x="-7" y="-50" width="14" height="54" rx="7" fill="$A" transform="translate(100 112) rotate(-24)"/>
<rect x="-7" y="-56" width="14" height="60" rx="7" fill="$A" transform="translate(114 106) rotate(-8)"/>
<rect x="-7" y="-54" width="14" height="58" rx="7" fill="$A" transform="translate(128 106) rotate(8)"/>
<rect x="-7" y="-42" width="14" height="46" rx="7" fill="$A" transform="translate(141 114) rotate(24)"/>
<rect x="-7" y="-40" width="14" height="44" rx="7" fill="$A" transform="translate(96 140) rotate(-62)"/>
<rect x="90" y="102" width="58" height="58" rx="20" fill="$A"/>
<path d="M98 112q-4 20 2 40" stroke="#FF8E98" stroke-width="4"/>
<path d="M100 186h40" stroke="#C93F4C" stroke-width="3"/>
''', shadow=(120, 198, 44, 5))

card('coast-patrol', 'light-bar', '''
<rect x="48" y="54" width="144" height="136" rx="8" fill="#253247"/>
<path d="M52 184V62q0-4 4-4h132" fill="none" stroke="#5A6C8C" stroke-width="3"/>
<rect x="60" y="68" width="120" height="110" rx="3" fill="#8C9AAE"/>
<rect x="64" y="72" width="112" height="102" fill="url(#$P-l)"/>
<rect x="34" y="30" width="172" height="30" rx="12" fill="#1B2638"/>
<rect x="42" y="36" width="72" height="18" rx="7" fill="$A"/>
<rect x="126" y="36" width="72" height="18" rx="7" fill="#5AB0FF"/>
<rect x="114" y="38" width="12" height="14" fill="#EEF1F5"/>
<path d="M66 36v18M90 36v18M150 36v18M174 36v18" stroke="#1B2638" stroke-width="2"/>
<path d="M48 41h12M72 41h12M132 41h12M156 41h12" stroke="#fff" stroke-width="2.5" stroke-opacity=".75"/>
''', shadow=(120, 192, 80, 6), defs='''
<linearGradient id="$P-l" x2="1" y2="1"><stop offset="0" stop-color="#FFD0D6"/><stop offset=".5" stop-color="#A9B6E6"/><stop offset="1" stop-color="#4A6EA8"/></linearGradient>''')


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
