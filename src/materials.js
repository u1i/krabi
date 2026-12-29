import { GLSL_NOISE, GLSL_ATMOS } from './atmosphere.js';

// Injects world-position varyings, custom albedo/roughness hooks and shared
// aerial perspective (matching the ocean & sky) into a MeshStandardMaterial.
export function enhanceStandardMaterial(material, sharedUniforms, opts = {}) {
  const { rock = false, emissiveBoost = 1.0 } = opts;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uNight = sharedUniforms.uNight;
    shader.uniforms.uFogDensity = sharedUniforms.uFogDensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${rock ? 'attribute float aAO;\nattribute float aSand;\nattribute float aHf;' : ''}
        varying float vAO;
        varying float vSand;
        varying float vHf;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp4.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vAO = ${rock ? 'aAO' : '1.0'};
        vSand = ${rock ? 'aSand' : '0.0'};
        vHf = ${rock ? 'aHf' : '0.0'};
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${GLSL_NOISE}
        ${GLSL_ATMOS}
        varying float vAO;
        varying float vSand;
        varying float vHf;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        ${
          rock
            ? /* glsl */ `
          vec3 wp = vWorldPos;
          vec3 wn = normalize(vWorldNormal);

          // Pale weathered Andaman limestone: cream-grey faces, broken seep streaks, rust stains
          float strata = fbm(vec2(wp.x * 0.03 + wp.z * 0.025, wp.y * 0.06));
          float streak = fbm(vec2(wp.x * 0.09 + wp.z * 0.07, wp.y * 0.028));
          float grain = vnoise(wp.xy * 0.9 + wp.z * 0.7) * 0.5 + vnoise(wp.zy * 2.2 + wp.x) * 0.5;
          float finePit = vnoise(wp.xy * 5.5 + wp.z * 3.1) * 0.5 + vnoise(wp.zy * 6.3 - wp.x) * 0.5;

          vec3 rockDark = vec3(0.11, 0.105, 0.10);
          vec3 rockMid = vec3(0.30, 0.285, 0.255);
          vec3 rockLight = vec3(0.48, 0.45, 0.39);

          vec3 albedo = mix(rockDark, rockMid, smoothstep(0.25, 0.72, streak));
          albedo = mix(albedo, rockLight, smoothstep(0.42, 0.78, strata) * 0.65);
          albedo *= 0.78 + 0.36 * grain + 0.12 * finePit;

          // Rust-orange iron mineral stains on weathered faces
          float rust = smoothstep(0.58, 0.8, fbm(vec2(wp.x * 0.08 + wp.z * 0.06, wp.y * 0.025 + 9.1)));
          albedo = mix(albedo, vec3(0.34, 0.17, 0.07), rust * 0.45);

          // Broken dark seep streaks (not continuous full-height curtains)
          float seep = fbm(vec2(wp.x * 0.2 + wp.z * 0.15, wp.y * 0.03));
          albedo *= mix(0.58, 1.15, smoothstep(0.32, 0.68, seep));

          // Lush green forest crowns + shrubs & vines clinging to ledges and cracks
          float mossN = fbm(wp.xz * 0.09 + wp.y * 0.06);
          float crownVeg = smoothstep(0.5, 0.76, vHf + (mossN - 0.5) * 0.42) * smoothstep(-0.35, 0.2, wn.y + 0.35);
          float ledgeVeg = smoothstep(0.38, 0.68, wn.y + (mossN - 0.5) * 0.85);
          float tuftVeg = smoothstep(0.6, 0.76, fbm(wp.xz * 0.22 + wp.y * 0.15)) * smoothstep(4.5, 10.0, wp.y);
          float veg = clamp(max(max(crownVeg, ledgeVeg * 0.9), tuftVeg), 0.0, 1.0);
          vec3 mossDark = vec3(0.025, 0.105, 0.02);
          vec3 mossLight = vec3(0.14, 0.29, 0.048);
          vec3 mossCol = mix(mossDark, mossLight, grain);
          albedo = mix(albedo, mossCol, veg * 0.96);

          // Bright white-sand beaches and sandbars (continuous world-space mask, no vertex teeth)
          float sandRing = smoothstep(2.8, 1.1, wp.y + (fbm(wp.xz * 0.28) - 0.5) * 1.6) * smoothstep(0.4, 0.72, wn.y);
          float sandMask = max(smoothstep(0.6, 0.95, vSand), sandRing);
          vec3 sandCol = mix(vec3(0.70, 0.63, 0.5), vec3(0.9, 0.84, 0.7), grain);
          albedo = mix(albedo, sandCol, sandMask);

          // Wet, dark tide line where waves lap rock and sand
          float wet = 1.0 - smoothstep(0.25, 1.3, wp.y + vnoise(wp.xz * 1.3) * 0.4);
          albedo *= mix(1.0, 0.56, wet);

          albedo *= mix(0.62, 1.08, clamp(vAO, 0.0, 1.0));
          diffuseColor.rgb = albedo;
          `
            : /* glsl */ `
          diffuseColor.rgb *= mix(0.65, 1.05, clamp(vAO, 0.0, 1.0));
          `
        }
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        ${
          rock
            ? /* glsl */ `
        {
          vec3 bp = vWorldPos;
          vec3 sc = vec3(1.0, 0.26, 1.0); // vertically stretched rock ribs
          float e = 0.45;
          float h0 = vnoise(bp.xz * 0.42 + sc.y * bp.y) * 0.55
                   + vnoise(bp.xy * 1.35 + bp.z * 0.7) * 0.28
                   + vnoise(bp.zy * 3.1 + bp.x * 1.4) * 0.17;
          float hx = vnoise((bp + vec3(e, 0.0, 0.0)).xz * 0.42 + sc.y * bp.y) * 0.55
                   + vnoise((bp + vec3(e, 0.0, 0.0)).xy * 1.35 + bp.z * 0.7) * 0.28
                   + vnoise((bp + vec3(e, 0.0, 0.0)).zy * 3.1 + bp.x * 1.4) * 0.17;
          float hy = vnoise(bp.xz * 0.42 + sc.y * (bp.y + e)) * 0.55
                   + vnoise(bp.xy * 1.35 + e * 1.35 + bp.z * 0.7) * 0.28
                   + vnoise((bp + vec3(0.0, e, 0.0)).zy * 3.1 + bp.x * 1.4) * 0.17;
          float hz = vnoise((bp + vec3(0.0, 0.0, e)).xz * 0.42 + sc.y * bp.y) * 0.55
                   + vnoise(bp.xy * 1.35 + (bp.z + e) * 0.7) * 0.28
                   + vnoise(bp.zy * 3.1 + e * 3.1 + bp.x * 1.4) * 0.17;
          vec3 grad = vec3(hx - h0, hy - h0, hz - h0) / e;
          vec3 wn = normalize(vWorldNormal);
          grad -= wn * dot(grad, wn);
          float camDist = length(cameraPosition - vWorldPos);
          float strength = mix(1.05, 0.45, smoothstep(100.0, 1600.0, camDist));
          vec3 viewGrad = (viewMatrix * vec4(grad, 0.0)).xyz;
          normal = normalize(normal - viewGrad * strength);
        }
        `
            : ''
        }
        `
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        ${
          rock
            ? /* glsl */ `
        // Multi-bounce light off bright sand & water into shaded limestone faces
        float bDay = smoothstep(-0.06, 0.3, uSunDir.y);
        vec3 bounce = mix(vec3(0.50, 0.44, 0.38), vec3(0.62, 0.68, 0.72), smoothstep(0.2, 0.55, uSunDir.y)) * bDay;
        bounce = mix(bounce, vec3(0.04, 0.065, 0.11), uNight);
        outgoingLight += diffuseColor.rgb * bounce;
        `
            : ''
        }
        #include <opaque_fragment>
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        rock
          ? /* glsl */ `
            float roughnessFactor = roughness;
            float wetR = 1.0 - smoothstep(0.35, 1.8, vWorldPos.y);
            roughnessFactor = mix(roughnessFactor, 0.26, wetR * 0.85);
          `
          : '#include <roughnessmap_fragment>'
      );

    // Apply aerial perspective before tone mapping / color space conversion
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      /* glsl */ `
      gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWorldPos, cameraPosition);
      #include <tonemapping_fragment>
      `
    );
  };

  material.customProgramCacheKey = () => (rock ? 'karst-rock-v1' : `bay-std-v1-${emissiveBoost}`);
  return material;
}
