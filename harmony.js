(function () {
  'use strict';

  var C = typeof window !== 'undefined' ? window.Colors : require('./colors');

  function hueDist(a, b) {
    var d = Math.abs(a - b);
    return d > 180 ? 360 - d : d;
  }

  function normalizeHue(h) {
    return ((h % 360) + 360) % 360;
  }

  var RULES = {
    complementary: {
      name: 'Complementary',
      offsets: [0, 180],
      tolerance: 30,
      desc: 'Opposite colors on the wheel — maximum contrast'
    },
    analogous: {
      name: 'Analogous',
      offsets: [0, 30, 60],
      tolerance: 20,
      desc: 'Adjacent colors — naturally harmonious'
    },
    triadic: {
      name: 'Triadic',
      offsets: [0, 120, 240],
      tolerance: 25,
      desc: 'Three equidistant colors — vibrant and balanced'
    },
    splitComplementary: {
      name: 'Split-Complementary',
      offsets: [0, 150, 210],
      tolerance: 25,
      desc: 'A softer version of complementary'
    },
    tetradic: {
      name: 'Tetradic',
      offsets: [0, 90, 180, 270],
      tolerance: 25,
      desc: 'Four colors forming a rectangle — rich palettes'
    },
    monochromatic: {
      name: 'Monochromatic',
      offsets: [0],
      tolerance: 15,
      desc: 'Variations of a single hue — refined and cohesive'
    }
  };

  function scoreRule(colors, rule) {
    var hues = colors.map(function (c) { return C.rgbToHsl(c.rgb[0], c.rgb[1], c.rgb[2])[0]; });
    var labs = colors.map(function (c) { return C.rgbToLab(c.rgb[0], c.rgb[1], c.rgb[2]); });

    if (rule.offsets.length === 1) {
      var maxHueDist = 0;
      for (var i = 0; i < hues.length; i++) {
        for (var j = i + 1; j < hues.length; j++) {
          var d = hueDist(hues[i], hues[j]);
          if (d > maxHueDist) maxHueDist = d;
        }
      }
      var monoScore = Math.max(0, 100 - (maxHueDist / rule.tolerance) * 50);
      var lightRange = 0;
      for (var li = 0; li < labs.length; li++) {
        for (var lj = li + 1; lj < labs.length; lj++) {
          var ld = Math.abs(labs[li][0] - labs[lj][0]);
          if (ld > lightRange) lightRange = ld;
        }
      }
      if (lightRange > 20) monoScore = Math.min(100, monoScore + 10);
      return { score: Math.round(Math.min(100, Math.max(0, monoScore))), baseHue: hues[0] };
    }

    var bestScore = 0;
    var bestBase = hues[0];

    for (var base = 0; base < 360; base += 3) {
      var idealHues = rule.offsets.map(function (off) { return normalizeHue(base + off); });
      var totalDist = 0;
      var matched = 0;

      for (var hi = 0; hi < hues.length; hi++) {
        var minDist = Infinity;
        for (var ii = 0; ii < idealHues.length; ii++) {
          var hd = hueDist(hues[hi], idealHues[ii]);
          if (hd < minDist) minDist = hd;
        }
        totalDist += minDist * (colors[hi].weight || 1);
        if (minDist <= rule.tolerance) matched++;
      }

      var totalWeight = 0;
      for (var wi = 0; wi < colors.length; wi++) totalWeight += (colors[wi].weight || 1);
      var avgDist = totalDist / totalWeight;
      var matchRatio = matched / hues.length;
      var s = Math.max(0, 100 - avgDist * (100 / (rule.tolerance * 2)));
      s = s * 0.6 + matchRatio * 100 * 0.4;

      if (s > bestScore) {
        bestScore = s;
        bestBase = base;
      }
    }

    return { score: Math.round(Math.min(100, Math.max(0, bestScore))), baseHue: bestBase };
  }

  function analyzeHarmony(colors) {
    var results = {};
    var bestKey = null;
    var bestScore = -1;

    Object.keys(RULES).forEach(function (key) {
      var r = scoreRule(colors, RULES[key]);
      results[key] = {
        name: RULES[key].name,
        desc: RULES[key].desc,
        score: r.score,
        baseHue: r.baseHue,
        offsets: RULES[key].offsets
      };
      if (r.score > bestScore) {
        bestScore = r.score;
        bestKey = key;
      }
    });

    return { rules: results, best: bestKey, bestScore: bestScore };
  }

  function classifySeason(colors) {
    var totalWeight = 0;
    var avgL = 0, avgA = 0, avgChroma = 0;

    for (var i = 0; i < colors.length; i++) {
      var lab = C.rgbToLab(colors[i].rgb[0], colors[i].rgb[1], colors[i].rgb[2]);
      var w = colors[i].weight || 1;
      avgL += lab[0] * w;
      avgA += lab[1] * w;
      avgChroma += Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]) * w;
      totalWeight += w;
    }

    avgL /= totalWeight;
    avgA /= totalWeight;
    avgChroma /= totalWeight;

    var warm = avgA > 0;
    var bright = avgL > 55;

    if (warm && bright) return { season: 'Spring', temp: 'Warm', quality: 'Light & Warm', desc: 'Fresh, warm, and clear — think golden tones, coral, warm greens' };
    if (!warm && bright) return { season: 'Summer', temp: 'Cool', quality: 'Light & Cool', desc: 'Soft, muted, and cool — think lavender, dusty rose, sage' };
    if (warm && !bright) return { season: 'Autumn', temp: 'Warm', quality: 'Deep & Warm', desc: 'Rich, earthy, and warm — think rust, olive, burgundy' };
    return { season: 'Winter', temp: 'Cool', quality: 'Deep & Cool', desc: 'Bold, high-contrast, and cool — think navy, emerald, true red' };
  }

  function checkContrast(colors) {
    var issues = [];
    for (var i = 0; i < colors.length; i++) {
      for (var j = i + 1; j < colors.length; j++) {
        var lab1 = C.rgbToLab(colors[i].rgb[0], colors[i].rgb[1], colors[i].rgb[2]);
        var lab2 = C.rgbToLab(colors[j].rgb[0], colors[j].rgb[1], colors[j].rgb[2]);
        var de = C.deltaE(lab1, lab2);

        if (de < 15) {
          issues.push({
            type: 'low-contrast',
            indices: [i, j],
            deltaE: Math.round(de * 10) / 10,
            msg: 'These colors are hard to distinguish (deltaE ' + Math.round(de) + ')'
          });
        }

        var hsl1 = C.rgbToHsl(colors[i].rgb[0], colors[i].rgb[1], colors[i].rgb[2]);
        var hsl2 = C.rgbToHsl(colors[j].rgb[0], colors[j].rgb[1], colors[j].rgb[2]);
        var hd = hueDist(hsl1[0], hsl2[0]);
        if (hd > 150 && hd < 210 && hsl1[1] > 60 && hsl2[1] > 60) {
          issues.push({
            type: 'vibrating',
            indices: [i, j],
            msg: 'High-saturation complementaries can vibrate visually'
          });
        }
      }
    }
    return issues;
  }

  function suggestImprovement(colors, harmonyResult) {
    var best = harmonyResult.best;
    var rule = RULES[best];
    if (!rule || rule.offsets.length <= 1) return null;

    var baseHue = harmonyResult.rules[best].baseHue;
    var idealHues = rule.offsets.map(function (off) { return normalizeHue(baseHue + off); });

    var worstIdx = -1;
    var worstDist = 0;

    for (var i = 0; i < colors.length; i++) {
      var hue = C.rgbToHsl(colors[i].rgb[0], colors[i].rgb[1], colors[i].rgb[2])[0];
      var minD = Infinity;
      for (var j = 0; j < idealHues.length; j++) {
        var d = hueDist(hue, idealHues[j]);
        if (d < minD) minD = d;
      }
      if (minD > worstDist) {
        worstDist = minD;
        worstIdx = i;
      }
    }

    if (worstIdx < 0 || worstDist < 10) return null;

    var origHsl = C.rgbToHsl(colors[worstIdx].rgb[0], colors[worstIdx].rgb[1], colors[worstIdx].rgb[2]);
    var closestIdeal = idealHues[0];
    var closestDist = Infinity;
    for (var k = 0; k < idealHues.length; k++) {
      var d2 = hueDist(origHsl[0], idealHues[k]);
      if (d2 < closestDist) { closestDist = d2; closestIdeal = idealHues[k]; }
    }

    var suggested = C.hslToRgb(closestIdeal, origHsl[1], origHsl[2]);

    return {
      index: worstIdx,
      original: colors[worstIdx].rgb,
      suggested: suggested,
      hueShift: Math.round(closestDist),
      reason: 'Shifting hue ' + Math.round(closestDist) + ' degrees toward the nearest ' + harmonyResult.rules[best].name.toLowerCase() + ' position'
    };
  }

  function overallScore(harmonyResult, contrastIssues) {
    var best = harmonyResult.bestScore;
    var penalty = Math.min(30, contrastIssues.length * 8);
    return Math.round(Math.max(0, Math.min(100, best - penalty)));
  }

  var exports = {
    RULES: RULES, hueDist: hueDist, normalizeHue: normalizeHue,
    scoreRule: scoreRule, analyzeHarmony: analyzeHarmony,
    classifySeason: classifySeason, checkContrast: checkContrast,
    suggestImprovement: suggestImprovement, overallScore: overallScore
  };

  if (typeof window !== 'undefined') window.Harmony = exports;
  if (typeof module !== 'undefined') module.exports = exports;
})();
