// Desenha o retrato em WebGL: a foto sobre o relevo, com luz, e a malha dos marcos por cima.
import { FACE, GRID, LENS, MESH, cameraOf } from './geometry.js'

const float = (n) => n.toFixed(4)

// A mesma conta de `seen` e `project`, em geometry.js. Mudou lá, mude aqui.
const VERTEX = `
attribute vec3 place;
attribute vec3 normal;
uniform vec2 turn;
uniform vec3 camera;
uniform vec2 stage;
uniform float grain;
uniform float lift;
varying vec2 uv;
varying vec3 facing;
const float FAR = ${float(LENS.distance)};
const vec2 PHOTO = vec2(${float(FACE.width)}, ${float(FACE.height)});
const vec3 AXIS = vec3(0., ${float(LENS.axisY - FACE.height / 2)}, 0.);

vec3 spin(vec3 v, vec2 angle) {
  vec2 c = cos(angle), s = sin(angle);
  v = vec3(v.x * c.x + v.z * s.x, v.y, v.z * c.x - v.x * s.x);
  return vec3(v.x, v.y * c.y + v.z * s.y, v.z * c.y - v.y * s.y);
}

void main() {
  vec2 angle = turn * mix(1., ${float(LENS.neckTurn)}, smoothstep(${float(LENS.neckFrom)}, ${float(LENS.neckTo)}, place.y * PHOTO.y));
  vec3 p = spin(vec3((place.xy - .5) * PHOTO * (1. - place.z / FAR), place.z) - AXIS, angle) + AXIS;
  vec2 at = (camera.yz + p.xy * camera.x * FAR / (FAR - p.z)) / stage;
  gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., -(p.z + lift) / FAR, 1.);
  gl_PointSize = grain;
  uv = place.xy;
  facing = spin(normal, angle);
}`

const SKIN = `
precision highp float;
varying vec2 uv;
varying vec3 facing;
uniform sampler2D photo;
uniform vec3 light;
uniform float lit;
const vec2 PX = 1. / vec2(${float(FACE.width)}, ${float(FACE.height)});

void main() {
  vec4 skin = texture2D(photo, uv);
  // O recorte da foto deixou uma poeira quase transparente em volta, que o giro estica.
  skin *= smoothstep(.15, .35, skin.a);
  vec4 a = texture2D(photo, uv + vec2(PX.x, 0.)), b = texture2D(photo, uv - vec2(PX.x, 0.));
  vec4 c = texture2D(photo, uv + vec2(0., PX.y)), d = texture2D(photo, uv - vec2(0., PX.y));
  vec4 around = .25 * (a + b + c + d);
  // A nitidez fica fora do contorno, onde o vizinho transparente viraria um fio claro.
  vec3 color = skin.rgb + (skin.rgb - around.rgb) * .9 * step(.9, around.a);
  // Nunca mais claro que os vizinhos, senão a borda da mandíbula ganha um halo. Para o escuro não há teto: cílio e cabelo seguem nítidos.
  color = min(color, max(skin.rgb, max(max(a.rgb, b.rgb), max(c.rgb, d.rgb))));
  color *= max(.34, 1. + lit * (dot(normalize(facing), normalize(light)) - .72));
  gl_FragColor = vec4(clamp(color, 0., skin.a), skin.a) * (1. - smoothstep(.86, 1., uv.y));
}`

const INK = `
precision highp float;
varying vec2 uv;
uniform float alpha;
uniform vec2 band;
uniform float dots;

void main() {
  float seen = smoothstep(band.x - .02, band.x + .02, uv.y) * (1. - smoothstep(band.y - .02, band.y + .02, uv.y));
  float round = 1. - dots * smoothstep(.3, .5, length(gl_PointCoord - .5));
  gl_FragColor = vec4(alpha * seen * round);
}`

function programOf(gl, fragment) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.bindAttribLocation(program, 0, 'place')
  gl.bindAttribLocation(program, 1, 'normal')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return { program }
  const names = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(program, i).name)
  return { program, at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) }
}

function textureOf(gl, image) {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR)
  return texture
}

/**
 * `draw(view)`, com `view = { pose, light, lit, mesh: { alpha, from, to }, width, height }`. A luz aponta do rosto para
 * a lâmpada: x para a direita, y para baixo, z para quem olha. Devolve null sem WebGL.
 */
export function createRenderer(canvas, image) {
  const gl = canvas.getContext('webgl')
  if (!gl || gl.isContextLost()) return null
  const programs = [SKIN, INK].map((fragment) => programOf(gl, fragment))
  const [skin, ink] = programs
  const drop = () => programs.forEach(({ program }) => gl.deleteProgram(program))
  if (!skin.at || !ink.at) {
    drop()
    return null
  }

  const texture = textureOf(gl, image)
  const buffers = []
  const load = (target, data) => {
    const buffer = gl.createBuffer()
    gl.bindBuffer(target, buffer)
    gl.bufferData(target, data, gl.STATIC_DRAW)
    buffers.push(buffer)
    return buffer
  }
  const [places, normals, marks] = [GRID.positions, GRID.normals, MESH.positions].map((data) => load(gl.ARRAY_BUFFER, data))
  const [faces, edges] = [GRID.indices, MESH.indices].map((data) => load(gl.ELEMENT_ARRAY_BUFFER, data))
  const feed = (slot, buffer) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(slot)
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0)
  }
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  return {
    draw({ pose, light, lit, mesh, width, height }) {
      if (!width || !height) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const size = { width: Math.round(width * ratio), height: Math.round(height * ratio) }
      // Dar tamanho ao canvas o apaga e realoca: só quando mudou.
      if (canvas.width !== size.width || canvas.height !== size.height) Object.assign(canvas, size)
      gl.viewport(0, 0, size.width, size.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      const { scale, left, top } = cameraOf(pose, { width, height })
      const use = ({ program, at }) => {
        gl.useProgram(program)
        gl.uniform2f(at.turn, pose.yaw, pose.pitch)
        gl.uniform3f(at.camera, scale, left, top)
        gl.uniform2f(at.stage, width, height)
      }

      use(skin)
      gl.uniform3fv(skin.at.light, light)
      gl.uniform1f(skin.at.lit, lit)
      feed(0, places)
      feed(1, normals)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces)
      gl.drawElements(gl.TRIANGLES, GRID.indices.length, gl.UNSIGNED_SHORT, 0)

      if (!mesh.alpha) return
      use(ink)
      gl.uniform1f(ink.at.alpha, mesh.alpha)
      gl.uniform2f(ink.at.band, mesh.from, mesh.to)
      gl.uniform1f(ink.at.grain, Math.min(3, 1 + 2 * scale) * ratio) // no celular, miúdos, para não cobrir olhos e boca
      gl.uniform1f(ink.at.lift, 30) // só na ordem de profundidade: a aresta é reta, e a pele entre dois marcos não
      feed(0, marks)
      gl.disableVertexAttribArray(1)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, edges)
      gl.uniform1f(ink.at.dots, 0)
      gl.drawElements(gl.LINES, MESH.indices.length, gl.UNSIGNED_SHORT, 0)
      gl.uniform1f(ink.at.dots, 1)
      gl.drawArrays(gl.POINTS, 0, MESH.positions.length / 3)
    },
    // O contexto fica: no StrictMode o mesmo canvas monta de novo, e um contexto perdido não volta.
    dispose() {
      buffers.forEach((buffer) => gl.deleteBuffer(buffer))
      gl.deleteTexture(texture)
      drop()
    },
  }
}
