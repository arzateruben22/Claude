// OC Ultra • Aurora Shift • GLSL ES 3.00 fragment helper.
// Include after the host's precision declarations. All colors are linear RGB.
// Pass the underlying neutral vehicle paint, not an already tinted source.
struct OCAuroraSurface {
    vec3 baseColor;
    float roughness;
    float metallic;
};

// mask.r = panel coverage, mask.g = dye coordinate, mask.b = vehicle height.
// NoV = dot of unit surface normal with unit surface-to-camera direction.
// mode 0 is normalized, 1 is still, 2 is view reactive. -1 disables sweep.
OCAuroraSurface ocAuroraShift(OCAuroraSurface source, vec3 mask, float NoV,
                              int mode, float sweepPhase) {
    vec3 m = clamp(mask, 0.0, 1.0);
    if (m.r <= 0.0) return source;

    // Neutral titanium panels over the game's standard charcoal paint.
    vec3 finish = vec3(0.215, 0.240, 0.274);
    float rough = 0.70;
    float metal = 0.05;

    if (mode == 1 || mode == 2) {
        float edge = 1.0 - clamp(NoV, 0.0, 1.0);
        float grazing = mode == 2 ? edge * edge * edge : 0.0;
        float t = clamp(m.g + grazing * 0.23, 0.0, 1.0);
        vec3 mint  = vec3(0.058, 0.795, 0.495);
        vec3 ice   = vec3(0.016, 0.470, 0.785);
        vec3 lilac = vec3(0.493, 0.174, 0.844);
        finish = mix(mint, ice, smoothstep(0.0, 0.50, t));
        finish = mix(finish, lilac, smoothstep(0.50, 1.0, t));
        finish = mix(finish, vec3(0.76, 0.91, 0.94), 0.20 * grazing);
        rough = 0.36;
        metal = 0.27;

        if (mode == 2 && sweepPhase >= 0.0 && sweepPhase <= 1.0) {
            // One soft reflected glint from sills to roof. Ends off the mesh.
            float center = mix(-0.22, 1.22, sweepPhase);
            float band = 1.0 - smoothstep(0.0, 0.19, abs(m.b - center));
            finish = mix(finish, vec3(0.81, 0.95, 0.99), band * 0.36);
            rough -= 0.055 * band;
        }
    }
    return OCAuroraSurface(mix(source.baseColor, finish, m.r),
                           mix(source.roughness, rough, m.r),
                           mix(source.metallic, metal, m.r));
}
