"""Run in a fresh bpy process with the Blender Studio Human Base Meshes v1.4.1 bundle."""
import math
import shutil
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector


def start(bundle, output):
    if output.suffix != ".blend" or output.exists() or output.is_symlink():
        raise SystemExit("Choose a new .blend file. Existing work is never replaced.")
    if not bundle.is_file():
        raise SystemExit("Pass the extracted human_base_meshes_bundle.blend file.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    head = "Head (Animation) - Realistic"
    jaw = "Jaw - Realistic"
    with bpy.data.libraries.load(str(bundle)) as (src, dest):
        if head not in src.collections or jaw not in src.objects:
            raise SystemExit("Missing animation head or jaw. Check the v1.4.1 bundle.")
        dest.collections = [head]
        dest.objects = [jaw]
    scene.collection.children.link(dest.collections[0])
    teeth = dest.objects[0]
    scene.collection.objects.link(teeth)
    # The bundle displays the dental arch separately above the head.
    # Approximate initial registration only. Fit the bite for each subject.
    teeth.location += Vector((0, -0.04485, -0.25335))
    bpy.context.view_layer.update()
    eyes = [o.matrix_world.translation for o in scene.objects if ".sclera." in o.name]
    if len(eyes) != 2:
        raise SystemExit("Unexpected eye hierarchy. Check the bundle version.")
    target = (eyes[0] + eyes[1]) / 2 + Vector((0, 0.045, -0.017))

    def place(data, offset):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = target + Vector(offset)
        obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()
        return obj

    for name, angle in (("Front", 0), ("Left 37", 37), ("Right 37", -37),
                        ("Left profile", 90), ("Right profile", -90)):
        camera = bpy.data.cameras.new(name)
        camera.lens = 85
        a = math.radians(angle)
        obj = place(camera, (0.88 * math.sin(a), -0.88 * math.cos(a), 0))
        if angle == 0:
            scene.camera = obj
    for name, offset, power in (("Window", (-0.45, -0.6, 0.52), 15),
                                ("Fill", (0.55, -0.4, 0.12), 7)):
        light = bpy.data.lights.new(name, "AREA")
        light.energy = power
        light.size = 0.65
        place(light, offset)
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.color = (0.22, 0.22, 0.22)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.render.resolution_x = scene.render.resolution_y = 768
    scene.render.resolution_percentage = 100
    output.parent.mkdir(parents=True, exist_ok=True)
    # Blender can replace an existing file. Claim the destination exclusively
    # after saving, in case another process created it while we built the scene.
    with tempfile.TemporaryDirectory(dir=output.parent) as directory:
        study = Path(directory) / "study.blend"
        result = bpy.ops.wm.save_as_mainfile(filepath=str(study), compress=True)
        if "FINISHED" not in result:
            raise SystemExit("Blender could not save the study.")
        try:
            with study.open("rb") as source, output.open("xb") as target:
                shutil.copyfileobj(source, target)
        except FileExistsError:
            raise SystemExit("Choose a new .blend file. Existing work is never replaced.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python start_head.py BUNDLE.blend NEW.blend")
    start(Path(sys.argv[1]).absolute(), Path(sys.argv[2]).absolute())
