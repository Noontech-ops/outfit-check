(function () {
  'use strict';

  var state = { colors: null, harmony: null, season: null, contrast: null, suggestion: null, image: null };

  var $ = function (sel) { return document.querySelector(sel); };

  function init() {
    setupDrop();
    setupCamera();
    setupControls();
  }

  function setupDrop() {
    var zone = $('#drop-zone');
    var input = $('#file-input');

    zone.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      if (input.files[0]) loadImage(input.files[0]);
    });

    zone.addEventListener('dragover', function (e) {
      e.preventDefault();
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', function () {
      zone.classList.remove('drag-over');
    });
    zone.addEventListener('drop', function (e) {
      e.preventDefault();
      zone.classList.remove('drag-over');
      if (e.dataTransfer.files[0]) loadImage(e.dataTransfer.files[0]);
    });
  }

  function setupCamera() {
    var btn = $('#camera-btn');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      btn.style.display = 'none';
      return;
    }
    btn.addEventListener('click', function () {
      var video = document.createElement('video');
      video.setAttribute('playsinline', '');
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(function (stream) {
          video.srcObject = stream;
          video.play();
          video.onloadedmetadata = function () {
            setTimeout(function () {
              var canvas = document.createElement('canvas');
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              canvas.getContext('2d').drawImage(video, 0, 0);
              stream.getTracks().forEach(function (t) { t.stop(); });
              processCanvas(canvas);
            }, 500);
          };
        })
        .catch(function () {});
    });
  }

  function setupControls() {
    $('#new-btn').addEventListener('click', reset);
    $('#export-btn').addEventListener('click', exportPalette);
  }

  function loadImage(file) {
    if (!file.type.startsWith('image/')) return;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement('canvas');
        var maxDim = 600;
        var scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        processCanvas(canvas);
      };
      img.src = reader.result;
      state.image = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function processCanvas(canvas) {
    var ctx = canvas.getContext('2d');
    var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var clusters = Colors.analyzeImage(imageData, 6);

    if (!clusters) {
      showError('Could not extract enough colors. Try a photo with more visible clothing.');
      return;
    }

    var significant = clusters.filter(function (c) { return c.weight > 0; });
    if (significant.length < 2) {
      showError('Not enough distinct colors found. Try a different photo.');
      return;
    }

    state.colors = significant;
    state.harmony = Harmony.analyzeHarmony(significant);
    state.season = Harmony.classifySeason(significant);
    state.contrast = Harmony.checkContrast(significant);
    state.suggestion = Harmony.suggestImprovement(significant, state.harmony);

    if (!state.image) {
      state.image = canvas.toDataURL();
    }

    render();
  }

  function render() {
    $('#upload-view').classList.add('hidden');
    $('#results-view').classList.remove('hidden');

    renderPreview();
    renderPalette();
    renderWheel();
    renderHarmony();
    renderSeason();
    renderContrast();
    renderSuggestion();
    renderScore();
  }

  function renderPreview() {
    var img = $('#preview-img');
    img.src = state.image;
  }

  function renderPalette() {
    var container = $('#palette');
    container.innerHTML = '';
    state.colors.forEach(function (c) {
      var swatch = document.createElement('div');
      swatch.className = 'swatch';
      swatch.style.background = Colors.rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]);
      var hex = Colors.rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]);
      swatch.title = hex;
      swatch.addEventListener('click', function () {
        navigator.clipboard.writeText(hex).catch(function () {});
        swatch.classList.add('copied');
        setTimeout(function () { swatch.classList.remove('copied'); }, 600);
      });
      container.appendChild(swatch);
    });
  }

  function renderWheel() {
    var canvas = $('#wheel');
    var size = canvas.width = canvas.height = Math.min(280, canvas.parentElement.clientWidth - 32);
    var ctx = canvas.getContext('2d');
    var cx = size / 2, cy = size / 2;
    var outerR = size / 2 - 8;
    var innerR = outerR - 28;

    ctx.clearRect(0, 0, size, size);

    for (var deg = 0; deg < 360; deg++) {
      var rad1 = (deg - 90) * Math.PI / 180;
      var rad2 = (deg + 1 - 90) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx + innerR * Math.cos(rad1), cy + innerR * Math.sin(rad1));
      ctx.lineTo(cx + outerR * Math.cos(rad1), cy + outerR * Math.sin(rad1));
      ctx.lineTo(cx + outerR * Math.cos(rad2), cy + outerR * Math.sin(rad2));
      ctx.lineTo(cx + innerR * Math.cos(rad2), cy + innerR * Math.sin(rad2));
      ctx.closePath();
      ctx.fillStyle = 'hsl(' + deg + ', 70%, 55%)';
      ctx.fill();
    }

    var best = state.harmony.best;
    var rule = state.harmony.rules[best];
    if (rule && rule.offsets.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      rule.offsets.forEach(function (off) {
        var angle = (Harmony.normalizeHue(rule.baseHue + off) - 90) * Math.PI / 180;
        var midR = (innerR + outerR) / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + midR * Math.cos(angle), cy + midR * Math.sin(angle));
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }

    state.colors.forEach(function (c) {
      var hsl = Colors.rgbToHsl(c.rgb[0], c.rgb[1], c.rgb[2]);
      var angle = (hsl[0] - 90) * Math.PI / 180;
      var r = (innerR + outerR) / 2;
      var px = cx + r * Math.cos(angle);
      var py = cy + r * Math.sin(angle);

      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = Colors.rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  function renderHarmony() {
    var container = $('#harmony-rules');
    container.innerHTML = '';
    var keys = Object.keys(state.harmony.rules);
    keys.sort(function (a, b) { return state.harmony.rules[b].score - state.harmony.rules[a].score; });

    keys.forEach(function (key) {
      var r = state.harmony.rules[key];
      var isBest = key === state.harmony.best;
      var el = document.createElement('div');
      el.className = 'rule' + (isBest ? ' best' : '');
      el.innerHTML =
        '<div class="rule-header">' +
          '<span class="rule-name">' + r.name + (isBest ? ' <span class="badge">Best Match</span>' : '') + '</span>' +
          '<span class="rule-score">' + r.score + '</span>' +
        '</div>' +
        '<div class="rule-bar"><div class="rule-fill" style="width:' + r.score + '%;background:' + scoreColor(r.score) + '"></div></div>' +
        '<div class="rule-desc">' + r.desc + '</div>';
      container.appendChild(el);
    });
  }

  function renderSeason() {
    var el = $('#season');
    var s = state.season;
    el.innerHTML =
      '<div class="season-badge season-' + s.season.toLowerCase() + '">' + s.season + '</div>' +
      '<div class="season-quality">' + s.quality + '</div>' +
      '<div class="season-desc">' + s.desc + '</div>';
  }

  function renderContrast() {
    var el = $('#contrast-issues');
    if (state.contrast.length === 0) {
      el.innerHTML = '<div class="no-issues">No contrast issues detected</div>';
      return;
    }
    el.innerHTML = '';
    state.contrast.forEach(function (issue) {
      var div = document.createElement('div');
      div.className = 'contrast-issue';
      var c1 = state.colors[issue.indices[0]].rgb;
      var c2 = state.colors[issue.indices[1]].rgb;
      div.innerHTML =
        '<div class="issue-swatches">' +
          '<span class="mini-swatch" style="background:' + Colors.rgbToHex(c1[0], c1[1], c1[2]) + '"></span>' +
          '<span class="issue-arrow">&harr;</span>' +
          '<span class="mini-swatch" style="background:' + Colors.rgbToHex(c2[0], c2[1], c2[2]) + '"></span>' +
        '</div>' +
        '<span class="issue-msg">' + issue.msg + '</span>';
      el.appendChild(div);
    });
  }

  function renderSuggestion() {
    var el = $('#suggestion');
    if (!state.suggestion) {
      el.innerHTML = '<div class="no-issues">Your palette is already well-harmonized</div>';
      return;
    }
    var s = state.suggestion;
    var origHex = Colors.rgbToHex(s.original[0], s.original[1], s.original[2]);
    var sugHex = Colors.rgbToHex(s.suggested[0], s.suggested[1], s.suggested[2]);
    el.innerHTML =
      '<div class="suggestion-swap">' +
        '<span class="mini-swatch" style="background:' + origHex + '"></span>' +
        '<span class="issue-arrow">&rarr;</span>' +
        '<span class="mini-swatch" style="background:' + sugHex + '"></span>' +
      '</div>' +
      '<div class="suggestion-reason">' + s.reason + '</div>';
  }

  function renderScore() {
    var score = Harmony.overallScore(state.harmony, state.contrast);
    var el = $('#overall-score');
    el.textContent = score;
    el.style.color = scoreColor(score);
    $('#score-label').textContent = score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Needs Work';
  }

  function scoreColor(s) {
    if (s >= 75) return '#4ade80';
    if (s >= 50) return '#facc15';
    if (s >= 25) return '#fb923c';
    return '#f87171';
  }

  function showError(msg) {
    var zone = $('#drop-zone');
    zone.querySelector('.drop-text').textContent = msg;
    setTimeout(function () {
      zone.querySelector('.drop-text').textContent = 'Drop an outfit photo or click to browse';
    }, 3000);
  }

  function reset() {
    state = { colors: null, harmony: null, season: null, contrast: null, suggestion: null, image: null };
    $('#results-view').classList.add('hidden');
    $('#upload-view').classList.remove('hidden');
    $('#file-input').value = '';
  }

  function exportPalette() {
    if (!state.colors) return;
    var lines = state.colors.map(function (c) {
      var hex = Colors.rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]);
      var hsl = Colors.rgbToHsl(c.rgb[0], c.rgb[1], c.rgb[2]);
      return hex + '  rgb(' + c.rgb.join(', ') + ')  hsl(' + Math.round(hsl[0]) + ', ' + Math.round(hsl[1]) + '%, ' + Math.round(hsl[2]) + '%)';
    });
    var text = 'Outfit Check — Palette\n\n' + lines.join('\n') +
      '\n\nBest harmony: ' + state.harmony.rules[state.harmony.best].name + ' (' + state.harmony.bestScore + '/100)' +
      '\nSeason: ' + state.season.season + ' (' + state.season.quality + ')';
    navigator.clipboard.writeText(text).catch(function () {});
    var btn = $('#export-btn');
    btn.textContent = 'Copied!';
    setTimeout(function () { btn.textContent = 'Copy Palette'; }, 1200);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
