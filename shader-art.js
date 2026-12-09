/* Vanilla port of the ShaderArt WebGL field: slow warped-noise smoke with an accent glow.
   Usage: ShaderArt(canvas, hostElement, { base, accent, ink, speed, intensity, scale, interactive }) */
(function () {
  var VERTEX = 'attribute vec2 position;\nvoid main() { gl_Position = vec4(position, 0.0, 1.0); }';
  var FRAGMENT = [
    'precision highp float;',
    'uniform vec3 base, accent, ink;',
    'uniform vec4 view, field; // view: size, pointer; field: time, scale, intensity, pull',
    'vec2 hash(vec2 p) {',
    '  vec3 q = fract(p.xyx * vec3(0.1031, 0.103, 0.0973)); q += dot(q, q.yzx + 33.33);',
    '  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;',
    '}',
    'float noise(vec2 p) {',
    '  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), e = vec2(1, 0);',
    '  return mix(mix(dot(hash(i), f), dot(hash(i + e), f - e), u.x),',
    '    mix(dot(hash(i + e.yx), f - e.yx), dot(hash(i + 1.0), f - 1.0), u.x), u.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float sum = 0.0;',
    '  for (int i = 0; i < 4; i++) {',
    '    sum += 0.5 * pow(0.45, float(i)) * noise(p);',
    '    p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(3.1, 1.7);',
    '  }',
    '  return sum;',
    '}',
    'void main() {',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * view.xy) / min(view.x, view.y), d = uv - view.zw;',
    '  float near = field.w * exp(-dot(d, d) * 5.0), t = field.x * 0.04;',
    '  vec2 p = (uv - d * near * 0.5) * 0.85 / field.y;',
    '  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));',
    '  vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + 0.6 * t), fbm(p + 3.0 * q + vec2(8.3, 2.8) - 0.5 * t));',
    '  float v = clamp(0.5 + 1.8 * fbm(p + 2.4 * r), 0.0, 1.0), lift = v + 0.9 * (length(r) - 0.15);',
    '  float light = smoothstep(0.35, 0.7, dot(base, vec3(0.2126, 0.7152, 0.0722)));',
    '  vec3 shade = mix(base * 0.7, mix(base, ink, 0.08), light);',
    '  vec3 color = mix(shade, mix(base, accent, mix(0.12, 0.08, light)), smoothstep(0.2, 0.8, v));',
    '  float halo = pow(smoothstep(0.3, 1.0, lift), 2.0), core = pow(smoothstep(0.7, 1.05, lift), 2.0);',
    '  float glow = (halo + core) * 0.75 * mix(1.0, 0.7, light) + near * 0.3;',
    '  color = mix(color, accent, clamp(glow * field.z, 0.0, 1.0));',
    '  float sheen = exp(-abs(q.x - q.y) * 18.0) * smoothstep(0.3, 0.8, v) * mix(0.1, 0.05, light);',
    '  color = mix(color, ink, core * core * mix(0.4, 0.0, light) * field.z + sheen);',
    '  color = mix(color, shade, smoothstep(0.35, 1.25, length(uv)) * 0.5);',
    '  gl_FragColor = vec4(color + hash(gl_FragCoord.xy + fract(field.x) * 61.0).x / 170.0, 1.0);',
    '}'
  ].join('\n');

  var LIMITS = { dpr: 2, ease: 3, pixels: 2000000, start: 80, step: 0.1 };
  var UNIFORMS = ['view', 'field', 'base', 'accent', 'ink'];

  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; });
  }

  function build(gl) {
    var program = gl.createProgram();
    var buffer = gl.createBuffer();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (s) {
      var shader = gl.createShader(s[0]);
      if (program && shader) {
        gl.shaderSource(shader, s[1]);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.deleteShader(shader);
    });
    if (program) {
      gl.bindAttribLocation(program, 0, 'position');
      gl.linkProgram(program);
    }
    if (!(program && buffer && gl.getProgramParameter(program, gl.LINK_STATUS))) {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      return null;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    var at = {};
    UNIFORMS.forEach(function (n) { at[n] = gl.getUniformLocation(program, n); });
    return { at: at, buffer: buffer, program: program };
  }

  function clamp(v, min, max, fallback) {
    return isFinite(v) ? Math.min(Math.max(v, min), max) : fallback;
  }

  window.ShaderArt = function (canvas, host, options) {
    var o = Object.assign({
      speed: 1, intensity: 0.7, scale: 1, interactive: true, paused: false,
      base: '#F7F4EE', accent: '#3f9a80', ink: '#0E2A26'
    }, options || {});

    var gl = canvas.getContext('webgl', { antialias: false, depth: false });
    if (!gl) { canvas.hidden = true; return; }

    var scene = null, frame = 0, last = 0, time = LIMITS.start, onScreen = true;
    var pointer = { over: false, pull: 0, x: 0, y: 0 };
    var motion = matchMedia('(prefers-reduced-motion: reduce)');
    var box = canvas.getBoundingClientRect();

    function setScene(next) {
      gl.useProgram(next ? next.program : null);
      if (scene) { gl.deleteProgram(scene.program); gl.deleteBuffer(scene.buffer); }
      scene = next;
      canvas.hidden = !scene;
      if (scene) {
        gl.uniform3fv(scene.at.base, hexToRgb(o.base));
        gl.uniform3fv(scene.at.accent, hexToRgb(o.accent));
        gl.uniform3fv(scene.at.ink, hexToRgb(o.ink));
      }
    }

    function pixels() {
      var ratio = Math.min(window.devicePixelRatio || 1, LIMITS.dpr);
      var area = Math.max(1, box.width * box.height * ratio * ratio);
      var fit = ratio * Math.min(1, Math.sqrt(LIMITS.pixels / area));
      return [box.width, box.height].map(function (s) { return Math.max(1, Math.floor(s * fit)); });
    }

    function draw(step) {
      if (!scene) return;
      var goal = pointer.over && o.interactive ? 1 : 0;
      pointer.pull += (goal - pointer.pull) * (1 - Math.exp(-step * LIMITS.ease));
      time += step * clamp(o.speed, 0, 4, 1);
      var px = pixels();
      if (canvas.width !== px[0] || canvas.height !== px[1]) { canvas.width = px[0]; canvas.height = px[1]; }
      gl.viewport(0, 0, px[0], px[1]);
      gl.uniform4fv(scene.at.view, [px[0], px[1], pointer.x, pointer.y]);
      gl.uniform4fv(scene.at.field, [time, clamp(o.scale, 0.25, 4, 1), clamp(o.intensity, 0, 1, 0.7), pointer.pull]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function tick(now) {
      var held = !scene || !onScreen || o.paused || motion.matches;
      var running = !(held || document.hidden);
      var step = running && last ? (now - last) / 1000 : 0;
      last = running ? now : 0;
      frame = running ? requestAnimationFrame(tick) : 0;
      draw(Math.min(step, LIMITS.step));
    }
    function wake() { if (!frame) frame = requestAnimationFrame(tick); }

    function see(entries) {
      box = canvas.getBoundingClientRect();
      if (entries && entries.length) onScreen = entries[entries.length - 1].isIntersecting;
      wake();
    }

    function aim(event) {
      var r = canvas.getBoundingClientRect();
      var side = Math.max(1, Math.min(r.width, r.height));
      if (event) {
        pointer.x = (event.clientX - (r.left + r.width / 2)) / side;
        pointer.y = ((r.top + r.height / 2) - event.clientY) / side;
      }
      pointer.over = !!event;
    }

    new ResizeObserver(function () { see(); }).observe(canvas);
    new IntersectionObserver(see).observe(canvas);
    window.addEventListener('resize', function () { see(); });
    document.addEventListener('visibilitychange', wake);
    motion.addEventListener('change', wake);
    host.addEventListener('pointermove', aim);
    host.addEventListener('pointerleave', function () { aim(null); });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); setScene(null); });
    canvas.addEventListener('webglcontextrestored', function () { setScene(build(gl)); wake(); });

    setScene(build(gl));
    wake();
  };
})();
