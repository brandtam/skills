---
name: sculpt-likeness
description: Build or refine a recognizable, animatable 3D human face from reference photos in Blender. Use for photo-based head sculpting, smile and dental corrections, or matching a real-time portrait viewer to Cycles. Excludes 2D photo edits and animal anatomy.
license: MIT
compatibility: The optional starter requires Python with bpy and the extracted Blender Studio Human Base Meshes v1.4.1 bundle.
metadata:
  version: "0.1.0"
---

# Sculpt a likeness

Use reference photos with permission. Build real volume that survives an orbit and a change of expression. Keep photos local and outside source control and web assets. Avoid projected portraits, cutouts, face decals and improvised heads made of primitive shapes. Preserve the existing design, clothes, pose, body and interactions unless asked to change them.

## Start with evidence

- Review supplied material first. Pick a neutral front, three-quarter, true profile and characteristic smile where available. A relaxed profile resolves lip projection. A familiar candid often captures the expression best. Ask only for missing evidence that would change the next decision. Continue with supported areas.
- Mark camera tilt, perspective, expression and obscured features per photo. Compare proportions relative to eye spacing within comparable views. Avoid measuring depth from a close wide-angle selfie. Distinguish viewer-left from the subject's left.
- Record three distinguishing features, the most uncertain one, and what already works. Preserve asymmetries supported across images. Reserve a different angle or candid for checking recognition.

## Start an editable study

For an existing good mesh, branch from its last accepted version. For a new adult human, use Blender Studio's Human Base Meshes v1.4.1 animation head with continuous eye and lip loops, separate eyes and a dental arch. Choose age-appropriate anatomy when the adult base is unsuitable.

### Optional Blender starter

Run [start_head.py](scripts/start_head.py) in a fresh Python process. It resets the scene and builds a neutral study with five fixed cameras and two soft area lights. Check the approximate jaw placement and bite before fitting expressions. The starter does not fit photos or rig the head.

1. Download [Blender Studio Human Base Meshes v1.4.1](https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip) separately and extract the ZIP. Set `BUNDLE` to the extracted `human_base_meshes_bundle.blend`. For another base, set up the views and lights manually.
2. Use a Python environment with [bpy](https://pypi.org/project/bpy/). Match the Python version and platform to an available wheel. The following example uses Python 3.11 and bpy 4.5.3.
3. In a private working directory, set `SKILL` to the installed skill folder and `OUT` to a new local `.blend` path. Use absolute paths for all three variables. Existing files and symlinks are refused.

```sh
python3.11 -m venv .venv
. .venv/bin/activate
python -m pip install bpy==4.5.3
python "${SKILL:?}/scripts/start_head.py" "${BUNDLE:?}" "${OUT:?}"
```

Reopen the output and check the front, both three-quarter views and both profiles before editing. Keep the original mesh intact.

## Fit identity before expression

1. Match the reference camera first. Use fixed front, both three-quarter and profile views for comparisons. Fit cranium, face width, cheek volume, jaw and chin in clay. Check silhouette before detail.
2. Fit eye spacing, lids wrapping the eyeballs, brow shape, nose bridge, tip and nostrils. Check lip depth and chin in profile. Inspect the head without hair, then block the hairline, part and gravity-driven masses against the skull. Correct a pointed crown in geometry before shading strands.
3. Keep a relaxed basis. Use compatible shape keys or a rig for closed smile and open smile. Lift cheeks and mouth corners together, narrow lower eyelids subtly where supported, and preserve lip thickness through the turn. Avoid a separate mouth patch with visible seams.
4. Fit upper teeth to a curved arch fixed to the skull. Hinge the lower teeth and gums with the jaw. Match the subject's actual tooth exposure, spacing and edge variation. For a clenched smile inspect jaw opening, lower lip coverage and corner direction. For a striped or fused row adjust separation and enamel shading independently. Check a mouth close-up from both sides before another full render.
5. Scrub the full transition. Inspect intermediate frames for clipping, gaps and sliding. For automated checks compare evaluated face and enamel triangles in the same coordinate space across frames, distinguishing gum contact from exposed tooth penetration. Verify suspicious frames visually.

## Compare and iterate

Hold camera, crop, expression and light constant. Compare previous and candidate against the same references. Record better, same or worse for silhouette, recognition, expression and motion, with one visible reason each. Change one feature group per round. Keep gains only when previously correct views survive. If changes oscillate, isolate topology, pose, camera or shading before further sculpting. Revert regressions. Prioritize the owner's recognition over a numerical score.

If the viewer differs from Cycles, first match model version, pose, lens, angle, exposure, normals, tone mapping and lights. Toggle the proof and orbit at the same angle. A crease visible only in one renderer warrants a lighting test before reshaping the cheek. For fixed lighting, try baking Cycles direct and indirect diffuse light with color onto face and enamel vertices. Preserve vertex correspondence across expressions and avoid lighting the baked color twice. Keep a neutral material for dynamic lighting. Recheck moving views and changing illumination.

## Save the result

Show matched stills, a turn and a smile transition when available. Label offline and interactive views accurately. State what remains uncertain. Save editable geometry, expression controls, lighting, cameras, proof renders, viewer version and a short comparison record in a versioned local folder. Keep candidate and owner-approved versions distinct. Reopen and verify before promoting.

When integration is requested, test at normal viewing distance and close range, check performance, loading fallback and motion preferences, and keep the character independent of unrelated interaction triggers. Keep private studies out of published builds unless authorized.
