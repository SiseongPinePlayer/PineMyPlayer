// 맨 아래 스펙트럼 — 24 대역 막대. 막대는 미리 만들어 두고 데이터가 오면 높이(--v)만 바꾼다.
(() => {
  const box = document.getElementById("spectrum");
  const bars = Array.from({ length: 24 }, () => box.appendChild(document.createElement("i")));
  const vals = new Float32Array(24);
  let got = false;

  function draw(s) {
    const bands = (s && s.bands) || [];
    if (!got && bands.length) { got = true; console.log(`spectrum: data arriving (${bands.length} bands)`); }
    for (let i = 0; i < bars.length; i++) {
      const v = Math.max(0, Math.min(1, bands[i] || 0));
      vals[i] = Math.max(v, vals[i] * 0.85);                    // 짧은 떨어짐 — 막대가 자연스럽게
      bars[i].style.setProperty("--v", vals[i].toFixed(3));
    }
  }

  Pine.ready.then((hello) => {
    if (!hello) { console.warn("spectrum: not connected to the app"); return; }
    if (!(Pine.permissions || []).includes("audio")) { console.warn("spectrum: no 'audio' permission", Pine.permissions); return; }
    Pine.subscribe("spectrum", draw, 30);
    console.log("spectrum: subscribed");
    setTimeout(() => { if (!got) console.warn("spectrum: subscribed but no data after 3 s"); }, 3000);
  });
})();
