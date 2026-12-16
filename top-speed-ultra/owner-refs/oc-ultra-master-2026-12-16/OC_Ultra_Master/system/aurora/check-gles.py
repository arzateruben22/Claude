"""Optional standalone smoke test for Linux with Mesa EGL and OpenGL ES 3."""
import ctypes as c
import os
from pathlib import Path

if not __debug__:
    raise SystemExit("Run this test without Python optimization so assertions are active.")

os.environ.setdefault("EGL_PLATFORM", "surfaceless")
os.environ.setdefault("LIBGL_ALWAYS_SOFTWARE", "1")
egl, gl = c.CDLL("libEGL.so.1"), c.CDLL("libGLESv2.so.2")
ptr, u, i, f, string = c.c_void_p, c.c_uint, c.c_int, c.c_float, c.c_char_p


def api(symbol, result, *params):
    symbol.restype, symbol.argtypes = result, params
    return symbol


# Use a one-pixel RGBA8 pbuffer. No game files, device context or network needed.
display = api(egl.eglGetDisplay, ptr, ptr)(None)
assert display and api(egl.eglInitialize, u, ptr, ptr, ptr)(display, None, None)
attrs = (i * 13)(0x3033, 1, 0x3040, 64, 0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3038)
cfg, count = ptr(), i()
assert api(egl.eglChooseConfig, u, ptr, ptr, ptr, i, ptr)(
    display, attrs, c.byref(cfg), 1, c.byref(count)) and count.value
surface = api(egl.eglCreatePbufferSurface, ptr, ptr, ptr, ptr)(
    display, cfg, (i * 5)(0x3057, 1, 0x3056, 1, 0x3038))
ctx = api(egl.eglCreateContext, ptr, ptr, ptr, ptr, ptr)(
    display, cfg, None, (i * 3)(0x3098, 3, 0x3038))
assert surface and ctx and api(egl.eglMakeCurrent, u, ptr, ptr, ptr, ptr)(display, surface, surface, ctx)
print(api(gl.glGetString, string, u)(0x1F02).decode(), gl.glGetString(0x1F01).decode())

vertex = b"""#version 300 es
void main() {
    vec2 xy = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
    gl_Position = vec4(xy, 0.0, 1.0);
}
"""
frag = b"""#version 300 es
precision highp float;
uniform vec3 testMask;
uniform float testNoV;
uniform int testMode;
uniform float testPhase;
out vec4 color;
""" + Path(__file__).with_name("aurora-shift.glsl").read_bytes() + b"""
void main(){
    OCAuroraSurface base = OCAuroraSurface(vec3(0.05, 0.1, 0.15), 0.8, 0.0);
    OCAuroraSurface s = ocAuroraShift(base, testMask, testNoV, testMode, testPhase);
    color = vec4(s.baseColor, s.roughness);
}
"""
program = api(gl.glCreateProgram, u)()
for kind, data in [(0x8B31, vertex), (0x8B30, frag)]:
    shader = api(gl.glCreateShader, u, u)(kind)
    api(gl.glShaderSource, None, u, i, ptr, ptr)(shader, 1, c.byref(string(data)), None)
    gl.glCompileShader(shader)
    ok = i()
    gl.glGetShaderiv(shader, 0x8B81, c.byref(ok))
    if not ok.value:
        log = c.create_string_buffer(4096)
        gl.glGetShaderInfoLog(shader, len(log), None, log)
        raise RuntimeError(log.value.decode())
    gl.glAttachShader(program, shader)
    gl.glDeleteShader(shader)
gl.glLinkProgram(program)
gl.glGetProgramiv(program, 0x8B82, c.byref(ok))
if not ok.value:
    log = c.create_string_buffer(4096)
    gl.glGetProgramInfoLog(program, len(log), None, log)
    raise RuntimeError(log.value.decode())
gl.glUseProgram(program)
gl.glViewport(0, 0, 1, 1)
gl.glDisable(0x0BD0)
mask, nov, mode, phase = [api(gl.glGetUniformLocation, i, u, string)(program, name)
                         for name in (b'testMask', b'testNoV', b'testMode', b'testPhase')]
assert min(mask, nov, mode, phase) >= 0


def pixel(level, angle=1.0, progress=-1.0, coverage=1.0, hue=0.5, height=0.5):
    gl.glUniform3f(mask, f(coverage), f(hue), f(height))
    gl.glUniform1f(nov, f(angle))
    gl.glUniform1i(mode, level)
    gl.glUniform1f(phase, f(progress))
    gl.glDrawArrays(4, 0, 3)
    rgba = (c.c_ubyte * 4)()
    gl.glReadPixels(0, 0, 1, 1, 0x1908, 0x1401, rgba)
    assert gl.glGetError() == 0
    return tuple(rgba)


def near(result, wanted):
    assert all(abs(x - y) <= 1 for x, y in zip(result, wanted)), (result, wanted)


near(pixel(2, 0.0, 0.5, 0.0), (13, 26, 38, 204))
near(pixel(0), (55, 61, 70, 179))
assert pixel(0) == pixel(0, 0.0, 0.5) == pixel(3)
assert pixel(1) == pixel(1, 0.0, 0.5)
assert pixel(1, hue=0.0) != pixel(1, hue=1.0)
assert pixel(2) != pixel(2, angle=0.0)
assert pixel(2) == pixel(2, progress=0.0, height=0.0) == pixel(2, progress=1.0, height=1.0)
assert pixel(2, progress=0.5)[0] > pixel(2)[0]
assert pixel(2, progress=0.5)[3] < pixel(2)[3]
assert pixel(2, progress=0.5, height=0.0) == pixel(2)
assert pixel(2, progress=0.5, height=1.0) == pixel(2)

gl.glDeleteProgram(program)
egl.eglMakeCurrent(display, None, None, None)
api(egl.eglDestroyContext, u, ptr, ptr)(display, ctx)
api(egl.eglDestroySurface, u, ptr, ptr)(display, surface)
api(egl.eglTerminate, u, ptr)(display)
print("Shader compiled and linked. Mask, palette, angle, glint and fallback checks passed.")
