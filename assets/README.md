# Gully Kite assets and visual guide

These assets come from the user-provided Figma screen export ZIP. The PNGs are portrait screen references, each approximately 390 × 884 px. They are ready for agents to inspect while implementing the app.

## Screen references

| Screen | File |
| --- | --- |
| Home | `images/home.png` |
| Match | `images/match.png` |
| Match result | `images/match-result.png` |
| Play with friends | `images/play-with-friends.png` |
| Lobby | `images/lobby.png` |
| Tutorial: pull | `images/tutorial-1.png` |
| Tutorial: loosen | `images/tutorial-2.png` |
| Tutorial: cut | `images/tutorial-3.png` |
| Ask a parent | `images/ask-a-parent.png` |
| Choose your flyer | `images/choose-your-flyer.png` |
| My patang | `images/my-patang.png` |
| Settings | `images/settings.png` |

## Selection artwork

| Use | File | Contents |
| --- | --- | --- |
| Kite selection | `images/kite-selection-sheet.jpeg` | Eight colorful diamond kites in a consistent illustrated style |
| Firki (charkhi) selection | `images/firki-selection-sheet.jpeg` | Six colorful kite-string reels in the same illustrated style |

These are white-background artwork sheets for agent reference. Each contains multiple illustrations in one image; they are not individual transparent sprites. If implementation needs separate selectable assets, crop the intended item and remove the white background cleanly while preserving its dark outline. Keep the variants visually consistent with the source sheet.

Use these as design references. They are complete screen captures, not isolated UI components or transparent production art. Avoid using a full screenshot as the background under a recreated, interactive screen. Crop or reuse a section only when that is intentional and visually appropriate.

## App icon

`images/app-icon-512.png` is the app icon at Play Store size. The Android launcher files in `client/android/app/src/main/res/mipmap-*` come from the same artwork.

## Visual language

- **Mood:** sunny, energetic, welcoming, kid-friendly. The setting is a colorful Indian neighborhood viewed from rooftops, with kites high in a bright sky.
- **Illustration:** use rich, painterly storybook art for scenery and characters. Keep foreground UI crisp and simple so the game remains readable over detailed backgrounds.
- **Composition:** portrait-first. Let the sky and kite occupy the upper space; anchor characters and rooftops toward the bottom. Place controls in a clear vertical stack near the bottom safe area. Use centered, rounded cards for forms and dialogs.
- **Shapes:** friendly pills and rounded rectangles, often with a dark outline or shadow. Small icons and badges can use circles. Avoid sharp, corporate dashboard styling.
- **Primary action:** saturated orange pill with dark outline and bold dark label.
- **Secondary action:** teal pill with dark outline and bold dark label.
- **Tertiary/navigation action:** deep navy pill with a light label.
- **Panels:** white or very pale blue, rounded, with navy text and clear spacing. Keep dense lists grouped into distinct rows.
- **Controls:** compact, high contrast, large enough for touch. Use icon plus label when the meaning may not be obvious.
- **Motion:** playful and buoyant; keep feedback quick and readable. Preserve user control and avoid motion that obscures gameplay.

## Color palette

Approximate colors sampled from the supplied screens. Use these as starting tokens, and adjust for contrast and the specific background.

| Role | Suggested token | Hex |
| --- | --- | --- |
| Sky blue | `sky` | `#36A9F9` |
| Light sky | `sky-light` | `#CBF1F8` |
| Ink / outline | `ink` | `#232238` |
| Primary action orange | `orange` | `#FF8A00` |
| Secondary action teal | `teal` | `#12B6A7` |
| Panel white | `surface` | `#FFFFFF` |
| Pale blue panel | `surface-soft` | `#E6F2FF` |
| Main text | `text` | `#171A2E` |

Orange and teal values are approximate from controls and may vary slightly by screen. Keep navy outlines consistent and check text contrast over illustrated areas.

## Typography

The raster exports do not identify the original font family. The lettering is playful, bold, and slightly condensed on game titles and action buttons; smaller UI text is a rounded, clean sans serif.

- Suggested display face: **Lilita One** for game titles and short, emphatic button labels.
- Suggested UI face: **Nunito Sans** for body copy, player names, settings, and supporting labels.
- Use a sturdy, high-contrast weight for buttons and headings. Use sentence case for explanatory copy and short uppercase labels only where the reference uses them.
- Keep body copy short and comfortably readable on a phone. Do not imitate the screenshot's font with an arbitrary condensed system font if the app already has a chosen family; follow the project's font setup when present.

These are implementation suggestions based on appearance, not verified Figma font metadata.

## Files already present

Audio assets are in `assets/audio/`. Keep new visual assets in `assets/images/` and preserve descriptive, lowercase, hyphenated filenames.

