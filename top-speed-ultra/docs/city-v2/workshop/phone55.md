# Harbor test drive

[Download the single-page build](OC-Ultra-Streets.zip) and extract OC-Ultra-Streets.html. Open the HTML in a WebGL 2 browser. A file preview may disable scripts. No account or server is needed by the game page itself.

This is a private test copy with both streets accessible. Start on Harbor at Orangewood. Look at the diner pickup counter and the motel sign, then compare the sidewalk, soil and road in rain. The first block is under review. The rest of the streets have their current game content. The production switch is unchanged.

The isolated build used the sources at 34e760e3f. The game TypeScript check, Vite and single-file packaging passed with the large chunk warning. The phone tool inserted only the test override before the module scripts. Removing that one insertion recovered the production HTML exactly. The ZIP passed a CRC check and its sole entry matched the phone file byte for byte. I have not opened this copy on a physical iPhone.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| Game page | 28,280,739 | d718737931ed462425c90987d8f73e7fb912a60c6bf7a285fd34c9c4a0b38446 |
| Test page | 28,280,785 | cd22fbe1b799c0293cc59bc744c5fcbd32496ca82ae6a8efc6523732670a3df7 |
| Archive | 17,215,024 | adaccc9a153b17ded896fc39101c40e2362629cb5c763b2e1128d71624fced4c |
