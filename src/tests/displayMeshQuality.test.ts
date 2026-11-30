import { expect, it, vi } from "vitest";
import { refineNativeDisplayMeshes } from "../cad/kernel/displayMesh";
import { createBoxMesh } from "../cad/kernel/meshConversion";
import type { KernelAdapter, KernelShape } from "../cad/kernel/KernelAdapter";

it.each(["PlainSolid LIMIT: parametric: tessellation budget exceeded", "Mesh exceeds the per-body resource limit. Simplify the model or use coarser tessellation."])("keeps smooth native display available within a bounded mesh limit: %s", message => {
  const mesh = { ...createBoxMesh("box", 2, 3, 4), geometrySource: "plainsolid" as const,
    geometryAssertions: { valid: true as const, volume: 24, surfaceArea: 52, solidCount: 1 } };
  const shape: KernelShape = { id: mesh.bodyId, kernelHandle: {} };
  const tessellate = vi.fn().mockImplementationOnce(() => { throw new Error(message); }).mockReturnValueOnce(mesh);
  const kernel = { tessellate } as unknown as KernelAdapter;
  const result = refineNativeDisplayMeshes(kernel, new Map([[mesh.bodyId, { shape, mesh }]]), [
    { id: mesh.bodyId, bounds: mesh.bounds, volume: 24 },
  ]);
  expect(result).toHaveLength(1);
  expect(Array.from(result[0].positions)).toEqual(Array.from(mesh.positions));
  expect(Array.from(result[0].indices)).toEqual(mesh.indices);
  expect(tessellate).toHaveBeenCalledTimes(2);
  expect(tessellate.mock.calls[1]).toEqual([shape, { linearDeflection: .5, angularDeflection: .2, analyticNormals: true }]);
});

it("preserves native geometry failures instead of masking them with a lower detail retry", () => {
  const mesh = { ...createBoxMesh("box", 2, 3, 4), geometrySource: "plainsolid" as const,
    geometryAssertions: { valid: true as const, volume: 24, surfaceArea: 52, solidCount: 1 } };
  const tessellate = vi.fn(() => { throw new Error("Invalid native surface"); });
  const shape: KernelShape = { id: mesh.bodyId, kernelHandle: {} };
  expect(() => refineNativeDisplayMeshes({ tessellate } as unknown as KernelAdapter,
    new Map([[mesh.bodyId, { shape, mesh }]]), [{ id: mesh.bodyId, bounds: mesh.bounds, volume: 24 }],
  )).toThrow("Invalid native surface");
  expect(tessellate).toHaveBeenCalledOnce();
});
