(function () {
  'use strict';

  function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(c) {
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  }

  function rgbToXyz(r, g, b) {
    var lr = srgbToLinear(r / 255);
    var lg = srgbToLinear(g / 255);
    var lb = srgbToLinear(b / 255);
    return [
      0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb,
      0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb,
      0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb
    ];
  }

  function xyzToRgb(x, y, z) {
    var lr =  3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
    var lg = -0.9692660 * x + 1.8760108 * y + 0.0415560 * z;
    var lb =  0.0556434 * x - 0.2040259 * y + 1.0572252 * z;
    return [
      Math.round(Math.min(255, Math.max(0, linearToSrgb(lr) * 255))),
      Math.round(Math.min(255, Math.max(0, linearToSrgb(lg) * 255))),
      Math.round(Math.min(255, Math.max(0, linearToSrgb(lb) * 255)))
    ];
  }

  var D65 = [0.95047, 1.00000, 1.08883];

  function labF(t) {
    return t > 0.008856 ? Math.cbrt(t) : (903.3 * t + 16) / 116;
  }

  function labFInv(t) {
    return t > 0.206897 ? t * t * t : (116 * t - 16) / 903.3;
  }

  function xyzToLab(x, y, z) {
    var fx = labF(x / D65[0]);
    var fy = labF(y / D65[1]);
    var fz = labF(z / D65[2]);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function labToXyz(L, a, b) {
    var fy = (L + 16) / 116;
    var fx = a / 500 + fy;
    var fz = fy - b / 200;
    return [labFInv(fx) * D65[0], labFInv(fy) * D65[1], labFInv(fz) * D65[2]];
  }

  function rgbToLab(r, g, b) {
    var xyz = rgbToXyz(r, g, b);
    return xyzToLab(xyz[0], xyz[1], xyz[2]);
  }

  function labToRgb(L, a, b) {
    var xyz = labToXyz(L, a, b);
    return xyzToRgb(xyz[0], xyz[1], xyz[2]);
  }

  function deltaE(lab1, lab2) {
    var dL = lab1[0] - lab2[0];
    var da = lab1[1] - lab2[1];
    var db = lab1[2] - lab2[2];
    return Math.sqrt(dL * dL + da * da + db * db);
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h, s, l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h * 360, s * 100, l * 100];
  }

  function hslToRgb(h, s, l) {
    h /= 360; s /= 100; l /= 100;
    if (s === 0) {
      var v = Math.round(l * 255);
      return [v, v, v];
    }
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
    ];
  }

  function rgbToHex(r, g, b) {
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function isSkinTone(r, g, b) {
    var h = rgbToHsl(r, g, b)[0];
    var s = rgbToHsl(r, g, b)[1];
    var l = rgbToHsl(r, g, b)[2];
    return h >= 5 && h <= 50 && s >= 15 && s <= 75 && l >= 20 && l <= 85 &&
           r > 60 && g > 40 && b > 20 && r > g && g > b;
  }

  function isNeutralBackground(r, g, b) {
    var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    var sat = rgbToHsl(r, g, b)[1];
    return (l > 220 || l < 30) && sat < 15;
  }

  function gaussianWeight(x, y, cx, cy, sigma) {
    var dx = x - cx, dy = y - cy;
    return Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
  }

  function extractPixels(imageData, maxSamples) {
    var data = imageData.data;
    var w = imageData.width, h = imageData.height;
    var cx = w / 2, cy = h / 2;
    var sigma = Math.min(w, h) * 0.4;
    var step = Math.max(1, Math.floor(Math.sqrt(w * h / maxSamples)));
    var pixels = [];
    var weights = [];

    for (var y = 0; y < h; y += step) {
      for (var x = 0; x < w; x += step) {
        var i = (y * w + x) * 4;
        var r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (a < 128) continue;
        if (isSkinTone(r, g, b)) continue;
        if (isNeutralBackground(r, g, b)) continue;
        var gw = gaussianWeight(x, y, cx, cy, sigma);
        if (gw < 0.05) continue;
        pixels.push([r, g, b]);
        weights.push(gw);
      }
    }
    return { pixels: pixels, weights: weights };
  }

  function kmeansInit(pixels, weights, k) {
    var centroids = [];
    var totalW = 0;
    for (var i = 0; i < weights.length; i++) totalW += weights[i];
    var idx = 0;
    var r = Math.random() * totalW;
    var cumW = 0;
    for (var j = 0; j < weights.length; j++) {
      cumW += weights[j];
      if (cumW >= r) { idx = j; break; }
    }
    centroids.push(pixels[idx].slice());

    for (var c = 1; c < k; c++) {
      var dists = [];
      var distSum = 0;
      for (var pi = 0; pi < pixels.length; pi++) {
        var minD = Infinity;
        for (var ci = 0; ci < centroids.length; ci++) {
          var d = 0;
          for (var ch = 0; ch < 3; ch++) {
            var diff = pixels[pi][ch] - centroids[ci][ch];
            d += diff * diff;
          }
          if (d < minD) minD = d;
        }
        var wd = minD * weights[pi];
        dists.push(wd);
        distSum += wd;
      }
      r = Math.random() * distSum;
      cumW = 0;
      for (var pi2 = 0; pi2 < dists.length; pi2++) {
        cumW += dists[pi2];
        if (cumW >= r) { centroids.push(pixels[pi2].slice()); break; }
      }
    }
    return centroids;
  }

  function kmeans(pixels, weights, k, maxIter) {
    if (pixels.length < k) {
      var result = [];
      for (var i = 0; i < pixels.length; i++) {
        result.push({ rgb: pixels[i].slice(), weight: weights[i] });
      }
      while (result.length < k) {
        result.push({ rgb: [128, 128, 128], weight: 0 });
      }
      return result;
    }

    var centroids = kmeansInit(pixels, weights, k);
    var assignments = new Array(pixels.length);

    for (var iter = 0; iter < (maxIter || 20); iter++) {
      var moved = false;

      for (var pi = 0; pi < pixels.length; pi++) {
        var minD = Infinity, best = 0;
        for (var ci = 0; ci < k; ci++) {
          var d = 0;
          for (var ch = 0; ch < 3; ch++) {
            var diff = pixels[pi][ch] - centroids[ci][ch];
            d += diff * diff;
          }
          if (d < minD) { minD = d; best = ci; }
        }
        if (assignments[pi] !== best) moved = true;
        assignments[pi] = best;
      }

      if (!moved && iter > 0) break;

      var sums = [];
      var counts = [];
      for (var ci2 = 0; ci2 < k; ci2++) {
        sums.push([0, 0, 0]);
        counts.push(0);
      }

      for (var pi2 = 0; pi2 < pixels.length; pi2++) {
        var a = assignments[pi2];
        var w = weights[pi2];
        sums[a][0] += pixels[pi2][0] * w;
        sums[a][1] += pixels[pi2][1] * w;
        sums[a][2] += pixels[pi2][2] * w;
        counts[a] += w;
      }

      for (var ci3 = 0; ci3 < k; ci3++) {
        if (counts[ci3] > 0) {
          centroids[ci3][0] = sums[ci3][0] / counts[ci3];
          centroids[ci3][1] = sums[ci3][1] / counts[ci3];
          centroids[ci3][2] = sums[ci3][2] / counts[ci3];
        }
      }
    }

    var clusterWeights = new Array(k).fill(0);
    for (var pi3 = 0; pi3 < pixels.length; pi3++) {
      clusterWeights[assignments[pi3]] += weights[pi3];
    }

    var result2 = [];
    for (var ci4 = 0; ci4 < k; ci4++) {
      result2.push({
        rgb: [Math.round(centroids[ci4][0]), Math.round(centroids[ci4][1]), Math.round(centroids[ci4][2])],
        weight: clusterWeights[ci4]
      });
    }
    result2.sort(function (a, b) { return b.weight - a.weight; });
    return result2;
  }

  function analyzeImage(imageData, k) {
    var extracted = extractPixels(imageData, 10000);
    if (extracted.pixels.length < 3) return null;
    return kmeans(extracted.pixels, extracted.weights, k || 6, 25);
  }

  if (typeof window !== 'undefined') {
    window.Colors = {
      rgbToLab: rgbToLab, labToRgb: labToRgb, deltaE: deltaE,
      rgbToHsl: rgbToHsl, hslToRgb: hslToRgb, rgbToHex: rgbToHex,
      rgbToXyz: rgbToXyz, xyzToRgb: xyzToRgb, xyzToLab: xyzToLab, labToXyz: labToXyz,
      isSkinTone: isSkinTone, isNeutralBackground: isNeutralBackground,
      extractPixels: extractPixels, kmeans: kmeans, kmeansInit: kmeansInit,
      analyzeImage: analyzeImage, srgbToLinear: srgbToLinear, linearToSrgb: linearToSrgb
    };
  }
  if (typeof module !== 'undefined') {
    module.exports = {
      rgbToLab: rgbToLab, labToRgb: labToRgb, deltaE: deltaE,
      rgbToHsl: rgbToHsl, hslToRgb: hslToRgb, rgbToHex: rgbToHex,
      rgbToXyz: rgbToXyz, xyzToRgb: xyzToRgb, xyzToLab: xyzToLab, labToXyz: labToXyz,
      isSkinTone: isSkinTone, isNeutralBackground: isNeutralBackground,
      kmeans: kmeans, kmeansInit: kmeansInit, analyzeImage: analyzeImage,
      srgbToLinear: srgbToLinear, linearToSrgb: linearToSrgb
    };
  }
})();
