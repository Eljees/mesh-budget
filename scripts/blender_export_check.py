"""Optional lightweight Blender pre-export budget check for mesh-budget.

Run inside Blender's Scripting workspace or headless:
    blender -b scene.blend --python scripts/blender_export_check.py -- --max-tris 15000 --max-pivot-offset 0.01
"""

import argparse
import math
import sys

try:
    import bpy
except ImportError:
    print("This helper script must be executed inside Blender (bpy unavailable).", file=sys.stderr)
    sys.exit(2)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Pre-export mesh-budget check for Blender.")
    parser.add_argument("--max-tris", type=int, default=15000)
    parser.add_argument("--max-pivot-offset", type=float, default=0.01)
    parser.add_argument("--selected-only", action="store_true")
    return parser.parse_args(argv)


def count_evaluated_tris(obj, depsgraph) -> int:
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    if mesh is None:
        return 0
    try:
        mesh.calc_loop_triangles()
        return len(mesh.loop_triangles)
    finally:
        eval_obj.to_mesh_clear()


def main() -> int:
    args = parse_args()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    objects = bpy.context.selected_objects if args.selected_only else bpy.context.scene.objects
    mesh_objects = [o for o in objects if o.type == "MESH"]

    total_tris = 0
    failures = []

    for obj in mesh_objects:
        tris = count_evaluated_tris(obj, depsgraph)
        total_tris += tris

        if obj.parent is None:
            loc = obj.location
            offset = math.sqrt(loc.x ** 2 + loc.y ** 2 + loc.z ** 2)
            if offset > args.max_pivot_offset:
                failures.append(
                    f"[mesh/pivot-offset] {obj.name}: origin ({loc.x:.2f}, {loc.y:.2f}, {loc.z:.2f}) "
                    f"exceeds max {args.max_pivot_offset}m"
                )

    if total_tris > args.max_tris:
        failures.append(
            f"[mesh/triangle-budget] scene total {total_tris:,} tris exceeds max {args.max_tris:,}"
        )

    if failures:
        print("mesh-budget pre-export check FAILED:")
        for line in failures:
            print(f"  {line}")
        return 1

    print(f"mesh-budget pre-export check PASSED ({len(mesh_objects)} meshes, {total_tris:,} tris).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
