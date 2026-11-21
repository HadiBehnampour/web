/* هیروی صفحهٔ اصلی: قفسهٔ سینه و ستون فقرات شیشه‌ای و محو در سمت چپ (three.js، رویه‌ای).
   سطح‌ها با سایه‌زن فرنل رسم می‌شوند (لبه روشن، میانه شفاف) و با حرکت ماوس نرم می‌چرخند. */
(function () {
  'use strict';
  var host = document.getElementById('hxRibs');
  if (!host) return;
  var hero = document.getElementById('heroStage') || document.body;
  var stage = document.querySelector('.hx-stage');

  function start() {
    if (typeof THREE === 'undefined') { setTimeout(start, 80); return; }
    try { build(); } catch (e) { host.classList.add('hx-failed'); if (window.console) console.warn('hero-ribs:', e); }
  }
  var seed = 4711;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

  function build() {
    var V3 = THREE.Vector3, W = host.clientWidth || 800, H = host.clientHeight || 800;
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(W, H);
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 60), root = new THREE.Group(), cage = new THREE.Group();
    // قفسه حول مرکز خودش می‌چرخد (نه حول یک نقطهٔ بیرونی)
    cage.position.set(1.25, -0.1, 0.35);
    root.position.set(-1.25, 0.1, -0.35);              // همان قاب‌بندی نزدیک قبلی، ولی محور چرخش وسط قفسه است
    root.add(cage);
    scene.add(root);

    var mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uNear: { value: 8.5 }, uFar: { value: 16 } },
      vertexShader: 'varying vec3 vN; varying vec3 vE; varying float vZ; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: [
        'uniform float uNear; uniform float uFar; varying vec3 vN; varying vec3 vE; varying float vZ;',
        'void main() {',
        '  float ndv = abs(dot(normalize(vN), normalize(vE)));',
        '  float rim = pow(1.0 - ndv, 2.0), soft = pow(1.0 - ndv, 1.15);',
        '  float a = (0.035 + soft * 0.24 + rim * 0.52) * (1.0 - smoothstep(uNear, uFar, vZ));',
        '  gl_FragColor = vec4(mix(vec3(0.54, 0.56, 0.61), vec3(0.95, 0.93, 0.94), rim * rim), a);',
        '}'
      ].join('\n')
    });

    /* نوار خمیده با مقطع بیضی (دنده) */
    function band(pathFn, segs, ringN, radFn) {
      var pos = [], idx = [], up = new V3(0, 1, 0), i, j;
      for (i = 0; i <= segs; i++) {
        var u = i / segs, P = pathFn(u), T = pathFn(Math.min(1, u + 0.004)).sub(pathFn(Math.max(0, u - 0.004))).normalize();
        var N = new V3().crossVectors(T, up).normalize(), B = new V3().crossVectors(T, N).normalize(), r = radFn(u);
        for (j = 0; j < ringN; j++) {
          var a = j / ringN * Math.PI * 2, cu = Math.cos(a) * r[0], sv = Math.sin(a) * r[1];
          pos.push(P.x + N.x * cu + B.x * sv, P.y + N.y * cu + B.y * sv, P.z + N.z * cu + B.z * sv);
        }
      }
      for (i = 0; i < segs; i++) for (j = 0; j < ringN; j++) {
        var j2 = (j + 1) % ringN, A = i * ringN + j, Bq = i * ringN + j2, C = (i + 1) * ringN + j, D = (i + 1) * ringN + j2;
        idx.push(A, C, Bq, Bq, C, D);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      cage.add(new THREE.Mesh(g, mat));
    }

    var TX = -1.25;
    for (var i = 0; i < 11; i++) {
      (function (i) {
        var q = Math.sin(Math.min(1, i / 6) * Math.PI / 2), y0 = 3.9 - i * 0.64, Wd = 2.15 + 0.8 * q, Dp = 1.3 + 0.55 * q, wob = (rnd() - 0.5) * 0.08;
        [-1, 1].forEach(function (s) {
          band(function (u) {
            var ph = (0.06 + 0.86 * u) * Math.PI;
            return new V3(TX + s * Wd * Math.sin(ph), y0 - 1.3 * (1 - Math.cos(ph)) / 2 + wob * Math.sin(u * 5), -0.35 - Dp * Math.cos(ph));
          }, 70, 14, function (u) { return [0.055, 0.16 * (1 - 0.35 * u)]; });
        });
        // مهره: تنه، زائدهٔ خاری و زائده‌های عرضی
        var zs = -0.35 - Dp + 0.12;
        var body = new THREE.CylinderGeometry(0.36, 0.37, 0.42, 26, 1, false); body.translate(TX, y0 + 0.03, zs + 0.2); cage.add(new THREE.Mesh(body, mat));
        var sp = new THREE.BoxGeometry(0.1, 0.22, 0.55); sp.translate(TX, y0 - 0.06, zs - 0.3); cage.add(new THREE.Mesh(sp, mat));
        var tr = new THREE.BoxGeometry(1.15, 0.13, 0.15); tr.translate(TX, y0 + 0.03, zs - 0.05); cage.add(new THREE.Mesh(tr, mat));
      })(i);
    }

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var hx = 0, hy = 0, on = 0, yaw = 0, pitch = 0, yv = 0, pv = 0, last = performance.now(), visible = true;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      hx = ((e.clientX - r.left) / r.width) * 2 - 1; hy = ((e.clientY - r.top) / r.height) * 2 - 1; on = 1;
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { on = 0; }, { passive: true });

    function frame(nowMs) {
      var dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
      if (visible) {
        // نمای سه‌رخ پایه + تاب آرام؛ با ماوس مستقیم و سریع‌تر می‌چرخد
        var t = nowMs / 1000, ty = (reduce ? 0 : Math.sin(t * 0.25) * 0.12 * (1 - 0.7 * on)) + hx * 0.42 * on, tp = hy * 0.18 * on;
        var k = 45, c = 2 * Math.sqrt(k);
        yv += ((ty - yaw) * k - yv * c) * dt; yaw += yv * dt;
        pv += ((tp - pitch) * k - pv * c) * dt; pitch += pv * dt;
        root.rotation.y = yaw; root.rotation.x = pitch;
        if (stage) { stage.style.setProperty('--hx-px', (-yaw * 40).toFixed(2) + 'px'); stage.style.setProperty('--hx-py', (-pitch * 50).toFixed(2) + 'px'); }
        renderer.render(scene, camera);
      }
      requestAnimationFrame(frame);
    }
    function resize() {
      var w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      var mobile = w / h < 0.95;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      // کل قفسه در قاب: دسکتاپ در نیمهٔ چپ، موبایل وسط
      var cz = mobile ? 11.5 : 7.9, cx = mobile ? 0.25 : 1.0;
      camera.position.set(cx, 0.35, cz);
      camera.lookAt(cx, 0.3, 0);
      camera.updateProjectionMatrix();
      mat.uniforms.uNear.value = cz + 0.6; mat.uniforms.uFar.value = cz + 8.1;
    }
    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
    host.classList.add('hx-ready');
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting && !document.hidden; }).observe(host);
    document.addEventListener('visibilitychange', function () { visible = !document.hidden; last = performance.now(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
