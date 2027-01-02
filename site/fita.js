// Faixa em 3D (WebGL2): tecido com espessura, trama, costura, luz e sombra. Quem não tem placa de vídeo fica com o desenho plano de faixa.js.
// Uma tela só, escondida, desenha todas as faixas: o celular não precisa manter uma cena para cada.
window.criarFita = () => {
  const gl = document.createElement('canvas').getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: !/[?&]faixa=3d\b/.test(location.search) });
  if (!gl) return null;
  const tela = gl.canvas;
  let perdida = false;
  tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdida = true; });

  const COMUM = `#version 300 es
  precision highp float; precision highp sampler2DShadow;`;
  const LUZ = `uniform mat4 uLuz; uniform sampler2DShadow uSombra;
  const vec2 DISCO[12] = vec2[](vec2(-.33,-.41),vec2(-.84,-.07),vec2(-.70,.46),vec2(-.20,.62),vec2(.96,-.19),vec2(.47,-.48),vec2(.52,.77),vec2(.19,-.89),vec2(.51,.06),vec2(-.32,-.93),vec2(-.79,-.60),vec2(.10,.18));
  float sombra(vec3 p, float raio, float folga) {
    vec4 q = uLuz * vec4(p, 1.); vec3 c = q.xyz * .5 + .5;
    if (any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.)))) return 1.;
    float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
    float t = 0.; for (int i = 0; i < 12; i++) t += texture(uSombra, vec3(c.xy + r * DISCO[i] * raio, c.z - folga)); return t / 12.;
  }`;
  const V_FITA = `${COMUM}
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 t; layout(location=3) in vec3 m;
  uniform mat4 uVista; out vec3 vP, vN, vT, vM; void main() { vP = p; vN = n; vT = t; vM = m; gl_Position = uVista * vec4(p, 1.); }`;
  // m: distância em larguras desde o começo, posição de lado a lado (-1 a 1), quanto é borda (0 a 1).
  const F_FITA = `${COMUM}
  in vec3 vP, vN, vT, vM; out vec4 cor; ${LUZ}
  uniform vec3 uDe, uPara, uSol, uTarja; uniform float uAvanco, uTotal, uPonta, uGraus, uPx;
  float acaso(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + 1.), f.x), f.y); }
  // Altura do tecido: gomos entre as costuras, ponto da linha e trama.
  const float FILAS = 4.5;
  float altura(vec2 q, float trama, float liso) {
    float k = q.y * FILAS, d = abs(fract(k) - .5) * 2.;
    float gomo = sqrt(max(0., 1. - pow(d, 4.)));
    float ponto = smoothstep(.72, 1., d) * (.5 + .5 * sin(q.x * 46. + floor(k + .5) * 2.1));
    float fio = sin(q.x * 118. + q.y * 59.) * sin(q.x * 118. - q.y * 59.);
    float ruga = ruido(vec2(q.x * 2.3, q.y * .9)) * .05 + ruido(vec2(q.x * 9., q.y * 2.)) * .012;
    return mix(gomo * .030 + ponto * .014 + fio * .0042 * trama, .012, liso) + ruga;
  }
  void main() {
    vec2 q = vec2(vM.x, vM.y * .5);
    float falta = uTotal - vM.x, liso = 0.;
    // Cores: a tinta avança pelos fios, sem linha reta.
    float borda = uAvanco * (uTotal + 1.) - .5 - vM.x + (ruido(vec2(q.x * 3., q.y * 34.)) - .5) * .5 + (ruido(q * 60.) - .5) * .16;
    vec3 base = mix(uDe, uPara, smoothstep(-.09, .09, borda));
    if (uPonta > .5 && falta > .62 && falta < 3.25) {
      base = uTarja;
      float k = (falta - .95) / .56, g = floor(k), f = fract(k);
      if (g >= 0. && g < 4. && g >= 4. - uGraus) { float e = fwidth(k); liso = smoothstep(0., e * 1.5, f) * (1. - smoothstep(.46, .46 + e * 1.5, f)); base = mix(base, vec3(.80, .79, .75), liso); }
    }
    vec3 N = normalize(vN), T = normalize(vT), W = normalize(cross(N, T));
    float chao = 1. - vM.z;
    float trama = clamp(uPx * .012 - .5, 0., 1.);
    float e = .006;
    float h = altura(q, trama, liso), hx = altura(q + vec2(e, 0.), trama, liso), hy = altura(q + vec2(0., e), trama, liso);
    vec3 B = normalize(N - (T * (hx - h) + W * (hy - h) * (dot(cross(N, T), W) > 0. ? 1. : -1.)) / e * .62 * chao);
    float k = q.y * FILAS, d = abs(fract(k) - .5) * 2.;
    float vinco = smoothstep(.62, 1., d) * chao * (1. - liso);
    float luz = dot(B, uSol), direta = smoothstep(-.12, 1., luz);
    float s = sombra(vP + N * uPx * .03, .010, .0016);
    s *= smoothstep(-.05, .18, dot(N, uSol));
    vec3 ceu = mix(vec3(.30, .28, .27), vec3(.70, .73, .78), B.y * .5 + .5);
    float fresco = pow(1. - abs(B.z), 3.) * (1. - vM.z * .75);
    vec3 c = base * (ceu * (1. - vinco * .42) + vec3(2.25, 2.14, 1.98) * direta * s * (1. - vM.z * .62));
    c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .90);
    // Penugem do algodão e brilho leve: o preto precisa dos dois para não virar um buraco.
    c += (base * .35 + .028) * fresco * (.35 + .65 * s);
    vec3 H = normalize(uSol + vec3(0., 0., 1.));
    c += pow(max(dot(B, H), 0.), mix(14., 42., liso)) * mix(.030, .11, liso) * s;
    // Linha da costura: um pouco mais clara que o pano.
    c += (base * .30 + .010) * smoothstep(.80, 1., d) * smoothstep(.1, .9, sin(q.x * 46. + floor(k + .5) * 2.1)) * chao * (1. - liso) * (.3 + s);
    c *= .93 + .14 * ruido(q * vec2(7., 24.)) * (1. - liso) + .05 * (acaso(floor(q * 130.)) - .5) * trama;
    c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
    cor = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
  }`;
  // Corda do muay thai: três cordões trançados, cada um de fios torcidos. m: distância em grossuras do cordão, ângulo em volta, qual cordão.
  const F_CORDA = `${COMUM}
  in vec3 vP, vN, vT, vM; out vec4 cor; ${LUZ}
  uniform vec3 uDe, uPara, uTrama, uSol; uniform float uAvanco, uTotal, uPx, uGrosso;
  float acaso(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + 1.), f.x), f.y); }
  // Sete fios torcidos por cordão, e a fibra dentro de cada fio.
  float altura(vec2 q, float trama) {
    float k = vM.z > 2.5 ? q.x : q.y * 7. / 6.28318 + q.x * 1.15, d = abs(fract(k) - .5) * 2.;
    return sqrt(max(0., 1. - d * d * d)) * .17 + sin(k * 44. + q.x * 9.) * .012 * trama + ruido(vec2(q.x * 3., q.y * 2. + vM.z * 9.)) * .03;
  }
  void main() {
    vec2 q = vec2(vM.x, vM.y);
    float borda = uAvanco * (uTotal + 2.) - 1. - vM.x + (ruido(vec2(q.x * 5., q.y * 9. + vM.z * 7.)) - .5) * 1.1;
    vec3 base = mix(uDe, vM.z > 1.5 ? uTrama : uPara, vM.z > 2.5 ? uAvanco : smoothstep(-.12, .12, borda));
    vec3 N = normalize(vN), T = normalize(vT), W = normalize(cross(T, N));
    float trama = clamp(uPx * .02 - .35, 0., 1.);
    float e = .02;
    float h = altura(q, trama), hx = altura(q + vec2(e, 0.), trama), hy = altura(q + vec2(0., e), trama);
    vec3 B = normalize(N - (T * (hx - h) + W * (hy - h)) / e * .62);
    float fundo = 1. - clamp(h / .16, 0., 1.);
    float s = sombra(vP + N * uGrosso * .10, .010, .0022) * smoothstep(-.05, .2, dot(N, uSol));
    float direta = smoothstep(-.12, 1., dot(B, uSol));
    vec3 ceu = mix(vec3(.30, .28, .27), vec3(.70, .73, .78), B.y * .5 + .5);
    // O encontro dos cordões recebe menos luz.
    float canto = mix(.5, 1., smoothstep(-.1, .8, N.z));
    vec3 c = base * (ceu * canto * (1. - fundo * .55) + vec3(2.25, 2.14, 1.98) * direta * s * (1. - fundo * .35));
    c += (base * .35 + .024) * pow(1. - abs(B.z), 3.) * (.25 + .6 * s) * canto;
    vec3 H = normalize(uSol + vec3(0., 0., 1.));
    c += pow(max(dot(B, H), 0.), 22.) * .07 * s;
    c *= .92 + .16 * ruido(q * vec2(14., 11.));
    c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
    cor = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
  }`;
  const F_NADA = `${COMUM} void main() {}`;
  // A parede atrás: só recebe a sombra.
  const V_FUNDO = `${COMUM} layout(location=0) in vec2 p; uniform vec3 uCaixa; out vec3 vP; out vec2 vQ; void main() { vQ = p; vP = vec3(p * uCaixa.xy, uCaixa.z); gl_Position = vec4(p, .999, 1.); }`;
  const F_FUNDO = `${COMUM} in vec3 vP; in vec2 vQ; out vec4 cor; ${LUZ} uniform float uForca; void main() { float t = (1. - sombra(vP, .020, 0.)) * .6 + (1. - sombra(vP, .046, 0.)) * .4; vec2 b = smoothstep(vec2(0.), vec2(.04, .22), 1. - abs(vQ)); cor = vec4(0., 0., 0., t * uForca * b.y); }`;

  const programa = (v, f) => {
    const p = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } }
    gl.linkProgram(p);
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const fita = programa(V_FITA, F_FITA);
  const so = programa(V_FITA, F_NADA);
  const fundo = programa(V_FUNDO, F_FUNDO);
  const trancada = programa(V_FITA, F_CORDA);
  if (!fita || !so || !fundo || !trancada) return null;

  const MAPA = 1024;
  const mapa = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, mapa);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, MAPA, MAPA, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const quadroLuz = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, quadroLuz);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, mapa, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // Corte da faixa: duas faces e as bordas arredondadas. [lado, altura, normal do lado, normal da altura, borda]
  const GROSSO = 0.062;
  const corte = [];
  for (const sinal of [1, -1]) {
    for (let i = 0; i <= 6; i++) corte.push([sinal * (1 - (2 * i) / 6) * (1 - GROSSO * 0.9), sinal * GROSSO, 0, sinal, 0]);
    for (let i = 1; i < 6; i++) { const a = Math.PI * (i / 6); corte.push([-sinal * (1 - GROSSO * 0.9 + Math.sin(a) * GROSSO * 0.9), sinal * Math.cos(a) * GROSSO, -sinal * Math.sin(a), sinal * Math.cos(a), Math.sin(a)]); }
  }
  const C = corte.length;
  const N = 420;
  const dados = new Float32Array((N + 1) * C * 12 + C * 12);
  const indices = new Uint16Array(N * C * 6 + (C - 2) * 3);
  let w = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < C; j++) { const a = i * C + j; const b = i * C + ((j + 1) % C); indices.set([a, b, a + C, b, b + C, a + C], w); w += 6; }
  for (let j = 1; j < C - 1; j++) { indices.set([(N + 1) * C, (N + 1) * C + j, (N + 1) * C + j + 1], w); w += 3; }
  const criarMalha = (bytes, quais) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, quais, gl.STATIC_DRAW);
    return { vao, vertices, quantos: quais.length };
  };
  const malha = criarMalha(dados.byteLength, indices);

  // A trança: três tubos de 12 lados e o arremate que amarra a ponta. Só é criada quando a página pede uma corda.
  const NC = 460;
  const VOLTA = 12;
  let corda = null;
  const RODA = Array.from({ length: VOLTA + 1 }, (_, j) => { const g = (j / VOLTA) * Math.PI * 2; return [Math.cos(g), Math.sin(g), g]; });
  const criarCorda = () => {
    const quais = new Uint16Array(4 * NC * VOLTA * 6);
    let k = 0;
    for (let f = 0; f < 4; f++) for (let i = 0; i < NC; i++) for (let j = 0; j < VOLTA; j++) { const o = f * (NC + 1) * (VOLTA + 1); const a = o + i * (VOLTA + 1) + j; const d = a + VOLTA + 1; quais.set([a, a + 1, d, a + 1, d + 1, d], k); k += 6; }
    const pontos = new Float32Array(4 * (NC + 1) * (VOLTA + 1) * 12);
    return { ...criarMalha(pontos.byteLength, quais), dados: pontos };
  };
  const plano = gl.createVertexArray();
  gl.bindVertexArray(plano);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const mais = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const vezes = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const um = (a) => { const m = Math.hypot(...a) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };
  const SOL = um([-0.42, 0.62, 0.66]);
  const linear = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

  /** pontos: [x, y, z, giro] em px, com y para baixo; z maior fica na frente. */
  return ({ l, a, escala, pontos, largura, lado, de, para, avanco, ponta, graus, sombra, tarja, trama }) => {
    if (perdida) return null;
    const N = trama ? NC : 420;
    const fim = pontos.length - 1;
    const c = [];
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * fim;
      const k = Math.min(fim - 1, Math.floor(u));
      const t = u - k;
      const [p0, p1, p2, p3] = [pontos[Math.max(0, k - 1)], pontos[k], pontos[k + 1], pontos[Math.min(fim, k + 2)]];
      const q = [0, 1, 2, 3].map((e) => 0.5 * (2 * p1[e] + (p2[e] - p0[e]) * t + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * t * t + (3 * p1[e] - p0[e] - 3 * p2[e] + p3[e]) * t * t * t));
      c.push([q[0] - l / 2, a / 2 - q[1], q[2], q[3]]);
    }
    const s = [0];
    for (let i = 1; i <= N; i++) s.push(s[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1], c[i][2] - c[i - 1][2]));
    const meia = largura / 2;
    // A largura do pano acompanha a curva de ponto em ponto e volta aos poucos para a direção de descanso: dobra sem beliscar.
    let guia = lado;
    const larguras = [];
    for (let i = 0; i <= N; i++) {
      const T = um(mais(c[Math.min(N, i + 1)], c[Math.max(0, i - 1)], -1));
      guia = um(mais(guia, T, -vezes(guia, T)));
      const queda = mais(lado, T, -vezes(lado, T));
      guia = um(mais(guia, queda, (vezes(queda, guia) < 0 ? -1 : 1) * 0.05 * vezes(queda, queda)));
      larguras.push(guia);
    }
    let o = 0;
    if (!trama) for (let i = 0; i <= N; i++) {
      const T = um(mais(c[Math.min(N, i + 1)], c[Math.max(0, i - 1)], -1));
      let W = um(mais(larguras[i], T, -vezes(larguras[i], T)));
      const g = c[i][3];
      W = um(mais([W[0] * Math.cos(g), W[1] * Math.cos(g), W[2] * Math.cos(g)], cruz(T, W), Math.sin(g)));
      const B = cruz(W, T);
      for (const [x, y, nx, ny, borda] of corte) {
        for (let e = 0; e < 3; e++) { dados[o + e] = c[i][e] + W[e] * x * meia + B[e] * y * largura; dados[o + 3 + e] = W[e] * nx + B[e] * ny; dados[o + 6 + e] = T[e]; }
        dados[o + 9] = s[i] / largura; dados[o + 10] = x; dados[o + 11] = borda;
        o += 12;
      }
      if (i === N) for (let j = 0; j < C; j++) { dados.copyWithin(o, o - C * 12, o - C * 12 + 12); dados.set(T, o + 3); dados[o + 11] = 1; o += 12; }
    }
    else {
      corda ??= criarCorda();
      const d = corda.dados;
      const raio = largura * 0.2;
      // Trança de verdade: cada cordão vai de um lado a outro e passa por cima e por baixo dos vizinhos.
      const giro = (Math.PI * 2) / (largura * 1.75);
      // O quarto tubo é o arremate: uma volta de linha perto da ponta. Depois dele os cordões se juntam e fecham.
      const ate = (x) => { let i = N; while (i > 1 && s[N] - s[i] < x * largura) i--; return i; };
      const [de0, de1] = [ate(0.95), ate(0.5)];
      const lados = c.map((_, i) => { const T = um(mais(c[Math.min(N, i + 1)], c[Math.max(0, i - 1)], -1)); const W = um(mais(larguras[i], T, -vezes(larguras[i], T))); return [W, cruz(W, T)]; });
      for (let f = 0; f < 4; f++) {
        if (f === 3) {
          for (let i = 0; i <= N; i++) {
            const u = de0 + (i / N) * (de1 - de0);
            const k = Math.min(N - 1, Math.floor(u));
            const T = um(mais(c[k + 1], c[k], -1));
            const A = um(mais(larguras[k], T, -vezes(larguras[k], T)));
            const U = cruz(A, T);
            const beira = Math.abs((i / N) * 2 - 1);
            const grosso = largura * 0.47 * Math.sqrt(Math.max(0, 1 - beira ** 8));
            const meio = mais(c[k], mais(c[k + 1], c[k], -1), u - k);
            for (let j = 0; j <= VOLTA; j++) {
              const g = (j / VOLTA) * Math.PI * 2;
              for (let e = 0; e < 3; e++) { const n = A[e] * Math.cos(g) + U[e] * Math.sin(g) * 0.8; d[o + e] = meio[e] + n * grosso; d[o + 3 + e] = n; d[o + 6 + e] = T[e]; }
              d[o + 9] = (i / N) * 6; d[o + 10] = g; d[o + 11] = 3;
              o += 12;
            }
          }
          continue;
        }
        const eixo = [];
        for (let i = 0; i <= N; i++) {
          const [W, Z] = lados[i];
          const t = s[i] * giro + (f * Math.PI * 2) / 3;
          const solta = Math.max(0, Math.min(1, ((s[N] - s[i]) / largura - 0.9) / 0.5));
          const abre = largura * (0.15 + 0.12 * solta * solta * (3 - 2 * solta));
          eixo.push(mais(mais(c[i], W, Math.sin(t) * abre), Z, Math.sin(2 * t) * abre * 0.5));
        }
        let guiaFio = [0, 0, 1];
        for (let i = 0; i <= N; i++) {
          const T = um(mais(eixo[Math.min(N, i + 1)], eixo[Math.max(0, i - 1)], -1));
          guiaFio = um(mais(guiaFio, T, -vezes(guiaFio, T)));
          const U = cruz(T, guiaFio);
          const resta = Math.min(1, (s[N] - s[i]) / (largura * 0.28));
          const fino = raio * Math.sqrt(1 - (1 - resta) ** 2);
          const [x, y, z] = eixo[i];
          const [gx, gy, gz] = guiaFio;
          for (const [co, se, g] of RODA) {
            const nx = gx * co + U[0] * se;
            const ny = gy * co + U[1] * se;
            const nz = gz * co + U[2] * se;
            d[o] = x + nx * fino; d[o + 1] = y + ny * fino; d[o + 2] = z + nz * fino;
            d[o + 3] = nx; d[o + 4] = ny; d[o + 5] = nz;
            d[o + 6] = T[0]; d[o + 7] = T[1]; d[o + 8] = T[2];
            d[o + 9] = s[i] / raio; d[o + 10] = g; d[o + 11] = f;
            o += 12;
          }
        }
      }
    }

    const px = Math.round(l * escala);
    const py = Math.round(a * escala);
    if (tela.width !== px || tela.height !== py) { tela.width = px; tela.height = py; }
    const fundura = 2400;
    const vista = new Float32Array([2 / l, 0, 0, 0, 0, 2 / a, 0, 0, 0, 0, -1 / fundura, 0, 0, 0, 0, 1]);
    const X = um(cruz([0, 1, 0], SOL));
    const Y = cruz(SOL, X);
    const rx = l * 0.56 + 160;
    const ry = a * 0.5 + 260;
    const luz = new Float32Array([X[0] / rx, Y[0] / ry, -SOL[0] / 2000, 0, X[1] / rx, Y[1] / ry, -SOL[1] / 2000, 0, X[2] / rx, Y[2] / ry, -SOL[2] / 2000, 0, 0, 0, 0, 1]);

    const m = trama ? corda : malha;
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, trama ? corda.dados : dados);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, quadroLuz);
    gl.viewport(0, 0, MAPA, MAPA);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(so.p);
    gl.uniformMatrix4fv(so.u.uVista, false, luz);
    gl.drawElements(gl.TRIANGLES, m.quantos, gl.UNSIGNED_SHORT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, px, py);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, mapa);
    const qual = trama ? trancada : fita;
    gl.useProgram(qual.p);
    gl.uniformMatrix4fv(qual.u.uVista, false, vista);
    gl.uniformMatrix4fv(qual.u.uLuz, false, luz);
    gl.uniform3fv(qual.u.uSol, SOL);
    gl.uniform3fv(qual.u.uDe, linear(de));
    gl.uniform3fv(qual.u.uPara, linear(para));
    gl.uniform1f(qual.u.uAvanco, avanco);
    gl.uniform1f(qual.u.uTotal, s[N] / (trama ? largura * 0.2 : largura));
    gl.uniform1f(qual.u.uPx, largura * escala);
    if (trama) {
      gl.uniform3fv(qual.u.uTrama, linear(trama));
      gl.uniform1f(qual.u.uGrosso, largura);
    } else {
      gl.uniform1f(qual.u.uPonta, ponta ? 1 : 0);
      gl.uniform1f(qual.u.uGraus, graus);
      gl.uniform3fv(qual.u.uTarja, linear(tarja ?? '#94191b'));
    }
    gl.drawElements(gl.TRIANGLES, m.quantos, gl.UNSIGNED_SHORT, 0);
    if (sombra) {
      gl.bindVertexArray(plano);
      gl.useProgram(fundo.p);
      gl.uniformMatrix4fv(fundo.u.uLuz, false, luz);
      gl.uniform3f(fundo.u.uCaixa, l / 2, a / 2, -largura * 0.6);
      gl.uniform1f(fundo.u.uForca, sombra);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return tela;
  };
};
