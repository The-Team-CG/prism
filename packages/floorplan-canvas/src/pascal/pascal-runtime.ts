import { getMaterialPresetByRef } from "@pascal-app/core";
import { ProceduralItemNode } from "@pascal-app/core/procedural-items";
import { buildProceduralGeometry } from "@pascal-app/nodes/procedural-item";
import { configureViewer, createMaterialFromPreset, resolveSlotDefaultMaterial, type RenderShading } from "@pascal-app/viewer";
import { setDesignRuntime } from "./designs";
import { parseFinish, type Finish } from "./designs/finishes";

configureViewer({
  assetsBaseUrl: "",
  iconsBaseUrl: "/icons",
  sfxBaseUrl: "/audios/sfx",
  decoders: { basisPath: "/basis/" },
});

function finishMaterial(spec: Finish, shading: RenderShading) {
  const preset = getMaterialPresetByRef(`library:${spec.library}`);
  if (!preset) throw new Error(`Pascal has no library material "${spec.library}"`);
  const { albedoMap, aoMap, ...relief } = preset.maps;
  const repeat = spec.repeat ?? preset.mapProperties.repeatX;
  const normalScale = (spec.relief ?? 1) * preset.mapProperties.normalScaleX;
  return createMaterialFromPreset(
    {
      maps: spec.mode === "dye" ? relief : { albedoMap, aoMap, ...relief },
      mapProperties: {
        ...preset.mapProperties,
        color: spec.color,
        roughness: spec.roughness ?? preset.mapProperties.roughness,
        metalness: spec.metalness ?? preset.mapProperties.metalness,
        repeatX: repeat,
        repeatY: repeat,
        normalScaleX: normalScale,
        normalScaleY: normalScale,
        opacity: spec.opacity ?? preset.mapProperties.opacity,
        emissiveColor: spec.glow?.color ?? preset.mapProperties.emissiveColor,
        emissiveIntensity: spec.glow?.intensity ?? preset.mapProperties.emissiveIntensity,
      },
    },
    shading,
  );
}

setDesignRuntime({
  build: (recipe, parameters) =>
    buildProceduralGeometry(ProceduralItemNode.parse({ recipe, parameters })).batches.map(({ slot, geometry }) => ({ slot, geometry })),
  material: (ref, shading) => {
    const spec = parseFinish(ref);
    return spec ? finishMaterial(spec, shading as RenderShading) : resolveSlotDefaultMaterial(ref, shading as RenderShading);
  },
});
