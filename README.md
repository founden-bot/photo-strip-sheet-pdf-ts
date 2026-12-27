# photo-strip-sheet-pdf-ts

Pure TypeScript 1:1 physical-millimeter **4-cut photo booth strip** (`50 x 150 mm` / `2 x 6 in`, Life4Cuts / 인생네컷 / 4カット / 人生四格) and **Instax Mini instant photo card** (`54 x 86 mm`) printable sheet PDF and ZIP engine. Runs 100% client-side in the browser with zero server uploads and zero PDF runtime dependencies (`fflate` for optional ZIP packaging).

Live browser makers powered by this engine on Almighty:
- Free photo-to-strip maker: https://almighty.you/image-to-photo-strip
- 12-expression character photo booth maker: https://almighty.you/photo-strip-maker
- Japanese edition: https://almighty.you/ja/image-to-photo-strip
- Korean edition: https://almighty.you/ko/image-to-photo-strip

## Features

- **Exact 1:1 millimeter PDF 1.4 writer**: generates A4 (`210 x 297 mm`), US Letter (`215.9 x 279.4 mm`), or exact `4 x 6 in` (`101.6 x 152.4 mm`) photo-paper sheets with hairline scissor crop marks and a `50 mm` scale calibration bar.
- **Two physical formats**:
  - `strip4`: `50 x 150 mm` (`2 x 6 in`) 4-cut booth strips (4-up on A4/Letter, 2-up on 4x6 photo paper).
  - `instax`: `54 x 86 mm` Instax Mini instant cards (9-up on A4/Letter, 2-up on 4x6 photo paper).
- **Six print themes**: `midnight`, `cream`, `sakura`, `sky`, `retro`, `white`, with custom title, date stamp, and framing (`closeup`, `upper`, `full`).
- **Optional background cleanup & 300 DPI ZIP export**: bundles the exact 1:1 PDF plus individual 300 DPI strip/card PNGs.

## Quick Start

```ts
import {
  DEFAULT_STRIP_CONFIG,
  STRIP_FORMATS,
  STRIP_THEMES,
} from "photo-strip-sheet-pdf-ts";

console.log(STRIP_FORMATS.strip4); // { id: "strip4", wMm: 50, hMm: 150, ... }
console.log(Object.keys(STRIP_THEMES));
```

## License

MIT License.
