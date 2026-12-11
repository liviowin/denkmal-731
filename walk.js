// Begehung: first-person walk through the memorial and the site (ort.glb, real scale in metres).
(function () {
  const R = 20, INNER = 5, DEPTH = 1.5, EYE = 1.65, BODY = 0.27;
  const floorY = (x, z) => {
    const d = Math.max(Math.abs(x), Math.abs(z));
    if (d <= INNER) return -DEPTH;
    if (d >= R) return 0;
    return -DEPTH * (R - d) / (R - INNER);
  };
  // posts on a 0.655 m grid (paths along both axes and the centre stay free)
  const S = 0.655;
  const isPost = (i, j) => {
    const x = i * S, z = j * S;
    if (Math.abs(i) > 30 || Math.abs(j) > 30) return false;
    if (Math.abs(x) < 0.8 || Math.abs(z) < 0.8) return false;
    return Math.max(Math.abs(x), Math.abs(z)) >= INNER + 0.5;
  };
  // solid boxes: [cx, cz, sx, sz]
  const boxes = [
    [0, 24, 12, 0.5],                 // inscription wall
    [-1.3, -4.1, 1.8, 0.9], [1.3, -4.1, 1.8, 0.9], // blocks 7 and 8
    [3.9, 3.9, 0.9, 0.9],             // empty plinth
    [-100, 62, 112, 40],              // museum
    [80, 78, 82, 15], [80, 70, 12, 6], // headquarters
    [124, -59, 6, 6], [136, -59, 6, 6] // chimneys
  ];
  function blocked(x, z) {
    if (Math.abs(x) < 21 && Math.abs(z) < 21) {
      const i0 = Math.round(x / S), j0 = Math.round(z / S);
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++)
        if (isPost(i, j) && Math.abs(x - i * S) < BODY && Math.abs(z - j * S) < BODY) return true;
    }
    for (const [cx, cz, sx, sz] of boxes)
      if (Math.abs(x - cx) < sx / 2 + 0.2 && Math.abs(z - cz) < sz / 2 + 0.2) return true;
    return Math.abs(x) > 235 || z < -195 || z > 170;
  }

  let started = false;
  window.startWalk = function (host, glbUrl, setStatus) {
    if (started) { window.__walkResume && window.__walkResume(); return; }
    started = true;
    const THREE = window.THREE;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb9c3cc);
    scene.fog = new THREE.Fog(0xb9c3cc, 60, 420);
    const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 1200);
    scene.add(new THREE.HemisphereLight(0xdde6ee, 0x4a4438, 0.75));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
    sun.position.set(30, 50, 25); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 });
    sun.shadow.bias = -0.0004;
    scene.add(sun); scene.add(sun.target);

    new THREE.GLTFLoader().load(glbUrl, g => {
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(g.scene); setStatus("");
    }, e => { if (e.total) setStatus("Gelände wird geladen … " + Math.round(e.loaded / e.total * 100) + " %"); },
    () => setStatus("Modell konnte nicht geladen werden."));

    // player
    const P = { x: 0, z: 31, yaw: 0, pitch: -0.05 };
    const keys = {};
    const joy = { x: 0, y: 0 };
    const el = renderer.domElement;
    el.tabIndex = 0; el.setAttribute("aria-label", "Begehung: mit WASD oder Pfeiltasten gehen, mit der Maus ziehen zum Umsehen");
    addEventListener("keydown", e => { if (host.offsetParent && /^(Arrow|Key[WASD]|Shift)/.test(e.code)) { keys[e.code] = true; if (e.code.startsWith("Arrow")) e.preventDefault(); } });
    addEventListener("keyup", e => { keys[e.code] = false; });

    // look by dragging (mouse or finger outside the joystick)
    let look = null;
    el.addEventListener("pointerdown", e => { look = { id: e.pointerId, x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); el.focus(); });
    el.addEventListener("pointermove", e => {
      if (!look || e.pointerId !== look.id) return;
      P.yaw -= (e.clientX - look.x) * 0.0045; P.pitch -= (e.clientY - look.y) * 0.0045;
      P.pitch = Math.max(-1.2, Math.min(1.2, P.pitch)); look.x = e.clientX; look.y = e.clientY;
    });
    const endLook = e => { if (look && e.pointerId === look.id) look = null; };
    el.addEventListener("pointerup", endLook); el.addEventListener("pointercancel", endLook);

    // joystick
    const pad = host.querySelector(".joy"), knob = pad.querySelector("span");
    let jid = null;
    const setJoy = e => {
      const r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, m = r.width / 2;
      let dx = (e.clientX - cx) / m, dy = (e.clientY - cy) / m; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      joy.x = dx; joy.y = dy; knob.style.transform = `translate(${dx * m * 0.6}px,${dy * m * 0.6}px)`;
    };
    pad.addEventListener("pointerdown", e => { jid = e.pointerId; pad.setPointerCapture(jid); setJoy(e); e.stopPropagation(); });
    pad.addEventListener("pointermove", e => { if (e.pointerId === jid) setJoy(e); });
    const endJoy = e => { if (e.pointerId === jid) { jid = null; joy.x = joy.y = 0; knob.style.transform = ""; } };
    pad.addEventListener("pointerup", endJoy); pad.addEventListener("pointercancel", endJoy);

    // jump points
    host.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => {
      const [x, z, yaw] = b.dataset.go.split(",").map(Number); P.x = x; P.z = z; P.yaw = yaw; P.pitch = -0.05;
    }));

    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(host); resize();

    let last = performance.now(), running = true, bob = 0;
    window.__walkResume = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } };
    function tick(now) {
      if (!host.offsetParent) { running = false; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      let f = 0, s = 0;
      if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1;
      if (keys.KeyD) s += 1; if (keys.KeyA) s -= 1;
      if (keys.ArrowLeft) P.yaw += 1.8 * dt; if (keys.ArrowRight) P.yaw -= 1.8 * dt;
      f -= joy.y; s += joy.x;
      const speed = (keys.ShiftLeft || keys.ShiftRight ? 4.2 : 1.6) * Math.min(1, Math.hypot(f, s) || 0) / (Math.hypot(f, s) || 1);
      const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
      const vx = (-sin * f + cos * s) * speed * dt, vz = (-cos * f - sin * s) * speed * dt;
      if (!blocked(P.x + vx, P.z)) P.x += vx;
      if (!blocked(P.x, P.z + vz)) P.z += vz;
      if (vx || vz) bob += dt * 9;
      const y = floorY(P.x, P.z) + EYE + Math.sin(bob) * 0.025;
      cam.position.set(P.x, y, P.z);
      cam.rotation.set(P.pitch, P.yaw, 0, "YXZ");
      sun.position.set(P.x + 30, 50, P.z + 25); sun.target.position.set(P.x, 0, P.z);
      renderer.render(scene, cam);
      if (running) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };
})();
