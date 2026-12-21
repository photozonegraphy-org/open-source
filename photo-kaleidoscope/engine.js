"use strict";
const Kaleido = (() => {
  const tau = 2 * Math.PI;
  const ranges = {
    x: [0, 100],
    y: [0, 100],
    petals: [2, 32],
    zoom: [35, 320],
    direction: [-180, 180],
    angle: [-180, 180],
    twist: [-360, 360],
    rings: [0, 8],
    saturation: [0, 200],
    hue: [-180, 180],
    contrast: [50, 170],
    shade: [0, 100],
    spin: [-4, 4],
    orbit: [0, 40],
    pulse: [0, 60],
    duration: [2, 12],
  };
  const defaults = {
    x: 40,
    y: 50,
    petals: 8,
    zoom: 70,
    direction: 8,
    angle: 0,
    twist: 0,
    rings: 0,
    saturation: 125,
    hue: 0,
    contrast: 106,
    shade: 16,
    spin: 1,
    orbit: 8,
    pulse: 8,
    duration: 6,
  };
  const looks = [
    ["Bloom", {}],
    ["Vortex", { petals: 6, twist: 145, direction: 15, zoom: 82, spin: -2 }],
    ["Glass", { petals: 4, direction: 90, rings: 2, zoom: 65, hue: 85, contrast: 124 }],
    ["Pinwheel", { petals: 11, direction: 80, twist: -48, zoom: 70, hue: -45 }],
    ["Ripples", { petals: 7, twist: 20, rings: 4, zoom: 58, direction: -20, pulse: 23 }],
    ["Star", { petals: 5, angle: 18, direction: -33, zoom: 66, shade: 45, saturation: 156 }],
    ["Etching", { petals: 12, twist: 42, rings: 2, direction: 164, zoom: 47, saturation: 0, contrast: 142 }],
    ["Halo", { petals: 18, direction: 70, twist: -22, hue: 146, rings: 3, zoom: 85, contrast: 114 }],
  ];
  function validate(obj) {
    const p = {};
    for (const [key, [min, max]] of Object.entries(ranges)) {
      const x = obj?.[key];
      if (!Number.isInteger(x) || x < min || x > max) throw Error("Invalid recipe setting: " + key);
      p[key] = x;
    }
    return p;
  }
  function params(p, t) {
    const phase = tau * (t - Math.floor(t));
    return [
      p.x / 100 + ((Math.cos(phase) - 1) * p.orbit) / 200,
      p.y / 100 + (Math.sin(phase) * p.orbit) / 200,
      tau / p.petals,
      (p.angle * tau) / 360 + (phase * p.spin) / p.petals,
      (p.direction * tau) / 360,
      (p.twist * tau) / 360,
      p.rings,
      (100 / p.zoom) * (1 - (p.pulse / 200) * (1 - Math.cos(phase))),
      p.saturation / 100,
      Math.cos((p.hue * tau) / 360),
      Math.sin((p.hue * tau) / 360) / Math.sqrt(3),
      p.contrast / 100,
      p.shade / 100,
    ];
  }
  function dimensions(edge, ratio) {
    const r = { "1:1": 1, "4:5": 0.8, "9:16": 9 / 16, "16:9": 16 / 9, "3:2": 1.5 }[ratio];
    if (!Number.isFinite(r) || !Number.isInteger(edge) || edge < 4 || edge > 4096)
      throw Error("Unsupported canvas dimensions.");
    return r >= 1 ? [edge, Math.round(edge / r / 2) * 2] : [Math.round((edge * r) / 2) * 2, edge];
  }
  const mirror = (v) => 1 - Math.abs(1 - (v - 2 * Math.floor(v / 2)));
  function point(dx, dy, p, w, h, out) {
    const radius = Math.hypot(dx, dy);
    const turn = (Math.atan2(dy, dx) + p[3] + radius * p[5]) / p[2];
    const angle = p[4] + Math.abs(turn - Math.round(turn)) * p[2];
    const d = (p[6] ? mirror(radius * (p[6] + 1)) : radius) * p[7] * Math.min(w, h);
    out[0] = mirror(p[0] + (Math.cos(angle) * d) / w);
    out[1] = mirror(p[1] + (Math.sin(angle) * d) / h);
    out[2] = Math.min(1, radius * radius * p[12]);
    return out;
  }
  function software(ctx, img, p) {
    const W = ctx.canvas.width,
      H = ctx.canvas.height,
      w = img.width,
      h = img.height,
      src = img.data;
    const frame = ctx.createImageData(W, H),
      dst = frame.data,
      min = Math.min(W, H),
      uv = [],
      rgb = [];
    for (let y = 0, i = 0; y < H; y++)
      for (let x = 0; x < W; x++, i += 4) {
        point((x + 0.5 - W / 2) / min, (y + 0.5 - H / 2) / min, p, w, h, uv);
        const sx = Math.max(0, uv[0] * w - 0.5),
          sy = Math.max(0, uv[1] * h - 0.5),
          ix = sx | 0,
          iy = sy | 0;
        const a = 4 * (iy * w + ix),
          b = ix < w - 1 ? 4 : 0,
          c = iy < h - 1 ? w * 4 : 0,
          fx = sx - ix,
          fy = sy - iy;
        for (let j = 0; j < 3; j++) {
          const k = a + j;
          rgb[j] =
            (src[k] * (1 - fx) + src[k + b] * fx) * (1 - fy) +
            (src[k + c] * (1 - fx) + src[k + c + b] * fx) * fy;
        }
        const gray = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2],
          avg = (rgb[0] + rgb[1] + rgb[2]) / 3;
        for (let j = 0; j < 3; j++) {
          const hue = avg + (rgb[j] - avg) * p[9] + (rgb[(j + 2) % 3] - rgb[(j + 1) % 3]) * p[10];
          dst[i + j] = ((gray + (hue - gray) * p[8] - 127.5) * p[11] + 127.5) * (1 - uv[2]);
        }
        dst[i + 3] = 255;
      }
    ctx.putImageData(frame, 0, 0);
  }
  function gpu() {
    const surface = document.createElement("canvas");
    const gl = surface.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, "#version 300 es\n" + src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program, sh);
      gl.deleteShader(sh);
    }
    shader(
      gl.VERTEX_SHADER,
      `void main(){
 vec2 pos=vec2((gl_VertexID<<1)&2, gl_VertexID&2);
 gl_Position=vec4(pos*2.-1.,0.,1.);
 }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `precision highp float;
 uniform vec2 size;
 uniform sampler2D photo;
 uniform float p[13];
 out vec4 color;
 void main(){
 vec2 q=(gl_FragCoord.xy-size*.5)*vec2(1.,-1.)/min(size.x,size.y);
 float r=length(q);
 float turn=(atan(q.y,q.x)+p[3]+r*p[5])/p[2];
 float a=p[4]+abs(fract(turn+.5)-.5)*p[2];
 vec2 tex=vec2(textureSize(photo,0));
 float d=(p[6]>0.?1.-abs(1.-mod(r*(p[6]+1.),2.)):r)*p[7]*min(tex.x,tex.y);
 vec2 uv=vec2(p[0],p[1])+vec2(cos(a),sin(a))*d/tex;
 vec3 rgb=texture(photo,uv).rgb;
 float avg=(rgb.r+rgb.g+rgb.b)/3.;
 float gray=dot(rgb,vec3(.2126,.7152,.0722));
 vec3 hue=avg+(rgb-avg)*p[9]+(rgb.brg-rgb.gbr)*p[10];
 vec3 mapped=(mix(vec3(gray),hue,p[8])-.5)*p[11]+.5;
 color=vec4(mapped*(1.-min(1.,r*r*p[12])),1.);
 }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const size = gl.getUniformLocation(program, "size"),
      args = gl.getUniformLocation(program, "p[0]");
    let old;
    return (ctx, photo, p) => {
      const { width: w, height: h } = ctx.canvas;
      if (gl.isContextLost()) throw Error("Graphics context unavailable");
      if (old !== photo) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
        old = photo;
      }
      if (surface.width !== w || surface.height !== h) {
        surface.width = w;
        surface.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, w, h);
      gl.uniform1fv(args, p);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error("Graphics limit");
      ctx.drawImage(surface, 0, 0);
    };
  }
  function renderer() {
    let fast = null,
      cache = null,
      previous = null;
    try {
      fast = gpu();
    } catch {}
    return {
      get fast() {
        return !!fast;
      },
      render(c, photo, p, t, w, h) {
        if (c.width !== w) c.width = w;
        if (c.height !== h) c.height = h;
        const ctx = c.getContext("2d"),
          args = params(p, t);
        if (fast) {
          try {
            fast(ctx, photo, args);
            return;
          } catch {
            fast = null;
          }
        }
        if (previous !== photo) {
          cache = photo.getContext("2d").getImageData(0, 0, photo.width, photo.height);
          previous = photo;
        }
        software(ctx, cache, args);
      },
    };
  }
  return { defaults, ranges, looks, validate, params, dimensions, point, renderer };
})();
if (typeof module !== "undefined") module.exports = Kaleido;
