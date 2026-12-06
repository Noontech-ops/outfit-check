# Outfit Check

Drop a photo of your outfit and get instant color theory feedback — harmony scores, seasonal classification, contrast warnings, and actionable suggestions.

**[Live Demo](https://noontech-ops.github.io/outfit-check/)**

---

## How it works

### 1. Color extraction

The image is downscaled to 600 px max dimension, then every pixel is sampled with Gaussian center-weighting (σ = 0.4 × image radius) so foreground clothing dominates over background. Skin tones are detected via HSV range filtering (H 0–50°, S 20–80%, V 30–90%) and excluded. Neutral backgrounds (saturation < 10% or lightness < 8% / > 92%) are also removed.

The remaining pixels are clustered with **k-means++** (furthest-first seeding, then Lloyd's algorithm for up to 20 iterations). Each cluster's weight reflects how many pixels it represents.

### 2. CIE Lab color space

All perceptual comparisons use CIE Lab (D65 illuminant). The conversion pipeline:

```
sRGB → linear (gamma decode: threshold 0.04045, exponent 2.4)
     → XYZ (sRGB matrix, D65 whitepoint 0.95047 / 1.0 / 1.08883)
     → Lab (cube-root transfer with linear segment below ε = 0.008856)
```

Color difference uses Euclidean distance in Lab (ΔE*ab). Two colors below ΔE 15 are flagged as hard to distinguish.

### 3. Harmony scoring

Six harmony rules are evaluated by sweeping a base hue from 0° to 360° in 3° steps and measuring how close each extracted color falls to the rule's ideal positions:

| Rule | Hue offsets | Tolerance |
|------|-------------|-----------|
| Complementary | 0°, 180° | 30° |
| Analogous | 0°, 30°, 60° | 20° |
| Triadic | 0°, 120°, 240° | 25° |
| Split-Complementary | 0°, 150°, 210° | 25° |
| Tetradic | 0°, 90°, 180°, 270° | 25° |
| Monochromatic | single hue | 15° |

Each score is a weighted blend: 60% average hue distance (normalized to tolerance) + 40% match ratio (colors within tolerance / total). Monochromatic uses max intra-palette hue spread instead, with a +10 bonus for lightness range > 20 L* units.

### 4. Seasonal classification

Based on averaged Lab channels across the palette:

- **a\*** > 0 → warm, ≤ 0 → cool
- **L\*** > 55 → bright, ≤ 55 → deep

| Warm + Bright | Cool + Bright | Warm + Deep | Cool + Deep |
|---|---|---|---|
| Spring | Summer | Autumn | Winter |

### 5. Contrast check

- **Low contrast**: any pair with ΔE < 15
- **Vibrating colors**: complementary pair (hue distance 150–210°) where both saturations exceed 60%

### 6. Improvement suggestion

Finds the color furthest from its nearest ideal harmony position and suggests shifting its hue to that position (keeping saturation and lightness constant).

## Stack

Vanilla HTML / CSS / JS. No build step, no dependencies. Dark-mode-first with CSS custom properties.

## Tests

```
node test.js
```

53 tests covering Lab conversion accuracy, round-trip fidelity, ΔE symmetry, sRGB gamma correctness, HSL conversion, skin tone detection, background filtering, k-means++ convergence, harmony scoring, seasonal classification, contrast detection, and suggestion generation.

## License

MIT — 2026 Ibrahim Noon
