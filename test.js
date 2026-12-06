var Colors = require('./colors');
var Harmony = require('./harmony');

var passed = 0;
var failed = 0;

function assert(condition, msg) {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error('FAIL: ' + msg);
  }
}

function approx(a, b, tol) {
  return Math.abs(a - b) <= (tol || 0.5);
}

// --- CIE Lab conversion accuracy ---

var labWhite = Colors.rgbToLab(255, 255, 255);
assert(approx(labWhite[0], 100, 1), 'White L* should be ~100, got ' + labWhite[0]);
assert(approx(labWhite[1], 0, 1), 'White a* should be ~0, got ' + labWhite[1]);
assert(approx(labWhite[2], 0, 1), 'White b* should be ~0, got ' + labWhite[2]);

var labBlack = Colors.rgbToLab(0, 0, 0);
assert(approx(labBlack[0], 0, 1), 'Black L* should be ~0, got ' + labBlack[0]);

var labRed = Colors.rgbToLab(255, 0, 0);
assert(labRed[0] > 50 && labRed[0] < 55, 'Red L* should be ~53, got ' + labRed[0]);
assert(labRed[1] > 75, 'Red a* should be strongly positive, got ' + labRed[1]);

var labBlue = Colors.rgbToLab(0, 0, 255);
assert(labBlue[2] < -100, 'Blue b* should be strongly negative, got ' + labBlue[2]);

// --- Lab round-trip ---

function testRoundTrip(r, g, b) {
  var lab = Colors.rgbToLab(r, g, b);
  var rgb = Colors.labToRgb(lab[0], lab[1], lab[2]);
  return Math.abs(rgb[0] - r) <= 1 && Math.abs(rgb[1] - g) <= 1 && Math.abs(rgb[2] - b) <= 1;
}

assert(testRoundTrip(255, 0, 0), 'Round-trip red');
assert(testRoundTrip(0, 255, 0), 'Round-trip green');
assert(testRoundTrip(0, 0, 255), 'Round-trip blue');
assert(testRoundTrip(128, 64, 192), 'Round-trip purple');
assert(testRoundTrip(0, 0, 0), 'Round-trip black');
assert(testRoundTrip(255, 255, 255), 'Round-trip white');

// --- deltaE ---

var deSame = Colors.deltaE([50, 20, 30], [50, 20, 30]);
assert(deSame === 0, 'deltaE of identical colors should be 0');

var de1 = Colors.deltaE([50, 0, 0], [60, 0, 0]);
var de2 = Colors.deltaE([60, 0, 0], [50, 0, 0]);
assert(Math.abs(de1 - de2) < 0.001, 'deltaE should be symmetric');

var deDiff = Colors.deltaE([50, 20, 30], [80, -10, 60]);
assert(deDiff > 0, 'deltaE of different colors should be positive');

// --- sRGB gamma ---

assert(approx(Colors.srgbToLinear(0), 0, 0.001), 'srgbToLinear(0) = 0');
assert(approx(Colors.srgbToLinear(1), 1, 0.001), 'srgbToLinear(1) = 1');
assert(approx(Colors.linearToSrgb(0), 0, 0.001), 'linearToSrgb(0) = 0');
assert(approx(Colors.linearToSrgb(1), 1, 0.001), 'linearToSrgb(1) = 1');

var mid = Colors.srgbToLinear(0.5);
assert(mid > 0.2 && mid < 0.25, 'srgbToLinear(0.5) should be ~0.214, got ' + mid);

// --- HSL conversion ---

var hslRed = Colors.rgbToHsl(255, 0, 0);
assert(approx(hslRed[0], 0, 1), 'Red hue should be 0');
assert(approx(hslRed[1], 100, 1), 'Red saturation should be 100');
assert(approx(hslRed[2], 50, 1), 'Red lightness should be 50');

var hslGreen = Colors.rgbToHsl(0, 128, 0);
assert(approx(hslGreen[0], 120, 1), 'Green hue should be 120');

var hslBlue = Colors.rgbToHsl(0, 0, 255);
assert(approx(hslBlue[0], 240, 1), 'Blue hue should be 240');

var backRed = Colors.hslToRgb(0, 100, 50);
assert(backRed[0] === 255 && backRed[1] === 0 && backRed[2] === 0, 'HSL(0,100,50) -> (255,0,0)');

// --- Skin tone detection ---

assert(Colors.isSkinTone(200, 150, 120) === true, 'Typical skin tone should be detected');
assert(Colors.isSkinTone(0, 0, 255) === false, 'Blue is not skin tone');
assert(Colors.isSkinTone(50, 50, 50) === false, 'Dark gray is not skin tone');

// --- Background detection ---

assert(Colors.isNeutralBackground(250, 250, 250) === true, 'Near-white is background');
assert(Colors.isNeutralBackground(10, 10, 10) === true, 'Near-black is background');
assert(Colors.isNeutralBackground(200, 50, 50) === false, 'Red is not background');

// --- k-means ---

var simplePixels = [];
var simpleWeights = [];
for (var i = 0; i < 50; i++) {
  simplePixels.push([255, 0, 0]);
  simpleWeights.push(1);
}
for (var j = 0; j < 50; j++) {
  simplePixels.push([0, 0, 255]);
  simpleWeights.push(1);
}

var clusters = Colors.kmeans(simplePixels, simpleWeights, 2, 20);
assert(clusters.length === 2, 'k-means should return 2 clusters');

var c0 = clusters[0].rgb;
var c1 = clusters[1].rgb;
var isRedBlue = (c0[0] > 200 && c1[2] > 200) || (c1[0] > 200 && c0[2] > 200);
assert(isRedBlue, 'k-means should find red and blue clusters');

// --- k-means++ init ---

var inits = Colors.kmeansInit(simplePixels, simpleWeights, 2);
assert(inits.length === 2, 'k-means++ should produce 2 initial centroids');
var initDist = Math.abs(inits[0][0] - inits[1][0]) + Math.abs(inits[0][2] - inits[1][2]);
assert(initDist > 100, 'k-means++ centroids should be far apart');

// --- Harmony scoring ---

var compColors = [
  { rgb: [255, 0, 0], weight: 1 },
  { rgb: [0, 255, 255], weight: 1 }
];
var compResult = Harmony.analyzeHarmony(compColors);
assert(compResult.rules.complementary.score > 70, 'Red + cyan should score high on complementary: ' + compResult.rules.complementary.score);

var monoColors = [
  { rgb: [0, 0, 200], weight: 1 },
  { rgb: [0, 0, 150], weight: 1 },
  { rgb: [0, 0, 100], weight: 1 }
];
var monoResult = Harmony.analyzeHarmony(monoColors);
assert(monoResult.rules.monochromatic.score > 60, 'Blue shades should score high on monochromatic: ' + monoResult.rules.monochromatic.score);

// --- Hue distance ---

assert(Harmony.hueDist(10, 350) === 20, 'Hue distance wraps around');
assert(Harmony.hueDist(0, 180) === 180, 'Opposite hues = 180');
assert(Harmony.hueDist(90, 90) === 0, 'Same hue = 0');

// --- Seasonal classification ---

var warmBright = [
  { rgb: [255, 180, 100], weight: 1 },
  { rgb: [255, 200, 80], weight: 1 }
];
assert(Harmony.classifySeason(warmBright).season === 'Spring', 'Warm bright colors -> Spring');

var coolDark = [
  { rgb: [0, 60, 60], weight: 1 },
  { rgb: [20, 50, 50], weight: 1 }
];
assert(Harmony.classifySeason(coolDark).season === 'Winter', 'Cool dark colors -> Winter');

// --- Contrast check ---

var lowContrast = [
  { rgb: [100, 100, 100], weight: 1 },
  { rgb: [105, 105, 105], weight: 1 }
];
var issues = Harmony.checkContrast(lowContrast);
assert(issues.length > 0, 'Very similar colors should flag low contrast');
assert(issues[0].type === 'low-contrast', 'Issue type should be low-contrast');

var highContrast = [
  { rgb: [255, 0, 0], weight: 1 },
  { rgb: [0, 0, 255], weight: 1 }
];
var noIssues = Harmony.checkContrast(highContrast);
var lowContrastIssues = noIssues.filter(function (i) { return i.type === 'low-contrast'; });
assert(lowContrastIssues.length === 0, 'Red and blue should not flag low contrast');

// --- Suggestion ---

var offColors = [
  { rgb: [255, 0, 0], weight: 1 },
  { rgb: [0, 200, 200], weight: 1 },
  { rgb: [100, 200, 0], weight: 1 }
];
var offHarmony = Harmony.analyzeHarmony(offColors);
var sug = Harmony.suggestImprovement(offColors, offHarmony);
assert(sug === null || typeof sug.index === 'number', 'Suggestion should have an index or be null');
if (sug) {
  assert(sug.suggested.length === 3, 'Suggested color should be [r,g,b]');
  assert(typeof sug.reason === 'string' && sug.reason.length > 0, 'Suggestion should have a reason');
}

// --- Overall score ---

var goodHarmony = { bestScore: 85, best: 'complementary', rules: {} };
assert(Harmony.overallScore(goodHarmony, []) === 85, 'No issues -> full score');
assert(Harmony.overallScore(goodHarmony, [{ type: 'low-contrast' }]) === 77, 'One issue -> penalty');

// --- rgbToHex ---

assert(Colors.rgbToHex(255, 0, 0) === '#ff0000', 'Red hex');
assert(Colors.rgbToHex(0, 0, 0) === '#000000', 'Black hex');
assert(Colors.rgbToHex(255, 255, 255) === '#ffffff', 'White hex');

console.log('\n' + passed + '/' + (passed + failed) + ' tests passed');
if (failed > 0) process.exit(1);
