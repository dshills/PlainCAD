// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { validateMesh } from "../fabrication/meshValidation";
import { treatPocketEdge } from "../cad/features/pocketEdgeTreatment";
import type { KernelShape } from "../cad/kernel/KernelAdapter";
import { initializePlainSolidRuntime } from "./fixtures/plainSolidRuntime";

// A dedicated Vitest config includes *.contract.ts; the default suite does not.
// Existing fallback and OCCT-private tests retain their original initialization.
describe("PlainSolid real WASM provider contracts", () => {
  let Provider: Awaited<ReturnType<typeof initializePlainSolidRuntime>>;
  let kernel: InstanceType<Awaited<ReturnType<typeof initializePlainSolidRuntime>>>;
  const meshOptions = { linearDeflection: 0.05, angularDeflection: 0.1 };
  beforeAll(async () => {
    Provider = await initializePlainSolidRuntime();
    kernel = new Provider();
  }, 60000);

  function proof(shape: KernelShape) {
    const mesh = kernel.tessellate(shape, meshOptions);
    expect(mesh.geometrySource).toBe("plainsolid");
    expect(mesh.geometryAssertions).toMatchObject({ valid: true, solidCount: 1 });
    expect(mesh.indices.length).toBeGreaterThan(0);
    return mesh.geometryAssertions!;
  }

  it("executes real native geometry with independent clone ownership and world placement", () => {
    expect(Provider.isInitialized()).toBe(true);
    expect(typeof (globalThis as { plainSolidCall?: unknown }).plainSolidCall).toBe("function");
    const stock = kernel.createBox(20, 10, 8);
    const clone = kernel.cloneShape(stock);
    const placed = kernel.placeShape(stock, { translation: [30, 0, 4], rotation: [0, 0, 0] });
    try {
      expect(proof(stock).volume).toBeCloseTo(1600, 8);
      expect(proof(placed).volume).toBeCloseTo(1600, 8);
      expect(kernel.nativeBounds(placed)).toEqual({ min: [20, -5, 4], max: [40, 5, 12] });
      kernel.disposeShape(stock);
      expect(proof(clone).volume).toBeCloseTo(1600, 8);
      expect(kernel.nativeBounds(clone)).toEqual({ min: [-10, -5, 0], max: [10, 5, 8] });
    } finally {
      kernel.disposeShape(stock);
      kernel.disposeShape(clone);
      kernel.disposeShape(placed);
    }
  });

  it("splits one native planar body into two watertight owned B-reps and rejects tangent cuts", () => {
    const stock = kernel.createBox(20, 10, 8);
    const diagonal = {
      origin: { x: 0, y: 0, z: 4 }, normal: { x: 1, y: 0, z: 1 },
      u: { x: 0, y: 1, z: 0 }, v: { x: -1, y: 0, z: 1 },
    };
    try {
      expect(kernel.splitAvailable).toBe(true);
      expect(() => kernel.splitBody(stock, { ...diagonal, origin: { x: 100, y: 0, z: 4 } })).toThrow(/plane|split/i);
      expect(proof(stock).volume).toBeCloseTo(1600, 8);
      const halves = kernel.splitBody(stock, diagonal);
      try {
        expect(proof(halves.negative).volume).toBeCloseTo(800, 8);
        expect(proof(halves.positive).volume).toBeCloseTo(800, 8);
        expect(validateMesh(kernel.tessellate(halves.negative, meshOptions), false).shells).toBe(1);
        expect(validateMesh(kernel.tessellate(halves.positive, meshOptions), false).shells).toBe(1);
        kernel.disposeShape(stock);
        expect(proof(halves.positive).volume).toBeCloseTo(800, 8);
      } finally {
        kernel.disposeShape(halves.negative);
        kernel.disposeShape(halves.positive);
      }
    } finally { kernel.disposeShape(stock); }
  });

  it("rejects missed centers and late targets atomically while keeping the inputs usable", () => {
    const stock = kernel.createBox(20, 10, 8);
    const tool = kernel.createBox(2, 2, 8);
    const remote = kernel.placeShape(stock, { translation: [40, 0, 0], rotation: [0, 0, 0] });
    const missed = kernel.placeShape(tool, { translation: [80, 0, 0], rotation: [0, 0, 0] });
    let outputs: KernelShape[] = [];
    try {
      expect(() => kernel.cutScope([stock], [tool, missed])).toThrow(/Hole center 2/);
      expect(() => kernel.cutScope([stock, remote], [tool])).toThrow(/Hole target 2/);
      expect(proof(stock).volume).toBeCloseTo(1600, 8);
      expect(proof(remote).volume).toBeCloseTo(1600, 8);
      expect(proof(tool).volume).toBeCloseTo(32, 8);
      outputs = kernel.cutScope([stock], [tool]);
      expect(outputs).toHaveLength(1);
      expect(proof(outputs[0]).volume).toBeCloseTo(1568, 8);
      expect(proof(stock).volume).toBeCloseTo(1600, 8);
    } finally {
      [...outputs, stock, tool, remote, missed].forEach(shape => kernel.disposeShape(shape));
    }
  });

  it("rejects no-op cuts and disconnected joins without consuming either input", () => {
    const stock = kernel.createBox(20, 10, 8);
    const tool = kernel.createBox(2, 2, 8);
    const remote = kernel.placeShape(tool, { translation: [40, 0, 0], rotation: [0, 0, 0] });
    try {
      expect(() => kernel.cut(stock, remote)).toThrow();
      expect(() => kernel.fuse(stock, remote)).toThrow();
      expect(proof(stock).volume).toBeCloseTo(1600, 8);
      expect(proof(remote).volume).toBeCloseTo(32, 8);
    } finally {
      [stock, tool, remote].forEach(shape => kernel.disposeShape(shape));
    }
  });

  it("proves the signed exact volume change for both treatments at a blind pocket rim and floor", () => {
    const stock = kernel.createBox(40, 30, 10);
    const blank = kernel.createBox(10, 10, 2);
    const tool = kernel.placeShape(blank, { translation: [0, 0, 8], rotation: [0, 0, 0] });
    const pocket = kernel.cut(stock, tool);
    const outputs: KernelShape[] = [];
    try {
      const before = kernel.tessellate(pocket, meshOptions);
      expect(before.geometryAssertions!.volume).toBeCloseTo(11800, 8);
      for (const role of ["pocketRimEdge", "pocketFloorEdge"] as const) {
        const z = role === "pocketRimEdge" ? 10 : 8;
        const edge = { id: role, label: role, role, featureId: "pocket", bodyId: "stock", sourceEntityId: "line",
          start: { x: -5, y: -5, z }, end: { x: 5, y: -5, z },
          inward: { x: 0, y: 1, z: 0 }, outwardNormal: { x: 0, y: 0, z: 1 }, maxSize: 2 };
        for (const operation of ["fillet", "chamfer"] as const) {
          const result = treatPocketEdge(kernel, { shape: pocket, mesh: before }, edge, operation, 0.5);
          outputs.push(result.shape);
          const changed = 10 * 0.5 ** 2 * (operation === "fillet" ? 1 - Math.PI / 4 : 0.5);
          expect(proof(result.shape).volume).toBeCloseTo(11800 + (role === "pocketRimEdge" ? -changed : changed), 8);
          const expectedBounds = kernel.nativeBounds(pocket), actualBounds = kernel.nativeBounds(result.shape);
          for (const side of ["min", "max"] as const)
            expectedBounds[side].forEach((value, axis) => expect(actualBounds[side][axis]).toBeCloseTo(value, 8));
          expect(kernel.hasSharpStraightEdge(result.shape, edge.start, edge.end)).toBe(false);
          expect(kernel.hasSharpStraightEdge(pocket, edge.start, edge.end)).toBe(true);
        }
      }
      expect(proof(pocket).volume).toBeCloseTo(11800, 8);
    } finally {
      [...outputs, pocket, tool, blank, stock].forEach(shape => kernel.disposeShape(shape));
    }
  });

  it("round-trips exact placed STEP geometry and recovers after malformed input", () => {
    const stock = kernel.createBox(20, 10, 8);
    const placed = kernel.placeShape(stock, { translation: [30, 0, 4], rotation: [0, 0, 0] });
    let restored: KernelShape | undefined;
    try {
      expect(() => kernel.importStep("not a STEP file")).toThrow();
      const exported = kernel.exportStep([placed]);
      expect(exported.units).toBe("mm");
      expect(exported.before).toHaveLength(1);
      expect(exported.after).toHaveLength(1);
      for (const value of [...exported.before, ...exported.after]) {
        expect(value).toMatchObject({ valid: true, solidCount: 1 });
        expect(value.volume).toBeCloseTo(1600, 8);
        expect(value.bounds).toEqual({ min: [20, -5, 4], max: [40, 5, 12] });
      }
      const text = new TextDecoder().decode(exported.bytes);
      expect(text).toContain("ISO-10303-21;");
      restored = kernel.importStep(text);
      expect(proof(restored).volume).toBeCloseTo(1600, 8);
      expect(kernel.nativeBounds(restored)).toEqual(kernel.nativeBounds(placed));
    } finally {
      if (restored) kernel.disposeShape(restored);
      kernel.disposeShape(stock);
      kernel.disposeShape(placed);
    }
  });

  it("builds one analytic cylinder–torus–cylinder sweep and rejects gaps, corners and crossing paths", () => {
    const normal = { x: 0, y: 0, z: 1 };
    const point = (x: number, y: number) => ({ x, y, z: 0 });
    const route = [
      { start: point(-20, 0), end: point(0, 0) },
      { start: point(0, 0), end: point(20, 20), arc: { center: point(0, 20), angle: Math.PI / 2 } },
      { start: point(20, 20), end: point(20, 40) },
    ];
    const length = 40 + 10 * Math.PI;
    const shape = kernel.sweepChain(normal, 3, route);
    let clockwise: KernelShape | undefined;
    try {
      const result = proof(shape);
      expect(result.volume).toBeCloseTo(9 * Math.PI * length, 8);
      expect(result.surfaceArea).toBeCloseTo(6 * Math.PI * length + 18 * Math.PI, 8);
      const bounds = kernel.nativeBounds(shape);
      expect(bounds.min.map(Math.round)).toEqual([-20, -3, -3]);
      expect(bounds.max.map(Math.round)).toEqual([23, 40, 3]);
      const reflect = ({ x, y }: { x: number; y: number }) => point(x, -y);
      clockwise = kernel.sweepChain(normal, 3, route.map(piece => ({
        start: reflect(piece.start), end: reflect(piece.end), ...(piece.arc ? {
          arc: { center: reflect(piece.arc.center), angle: -piece.arc.angle },
        } : {}),
      })));
      expect(proof(clockwise).volume).toBeCloseTo(result.volume, 8);
      expect(kernel.nativeBounds(clockwise).min.map(Math.round)).toEqual([-20, -40, -3]);
      expect(() => kernel.sweepChain(normal, 3, [route[0], { ...route[1], start: point(0, 1) }])).toThrow();
      expect(() => kernel.sweepChain(normal, 3, [route[0], { start: point(0, 0), end: point(1, 5) }])).toThrow(/not tangent/);
      expect(() => kernel.sweepChain(normal, 20, route)).toThrow(/smaller than each path bend radius/);
      const corners = [point(20, 0), point(0, 20), point(-20, 0), point(0, -20)];
      const loop = corners.map((start, index) => ({ start, end: corners[(index + 1) % corners.length],
        arc: { center: point(0, 0), angle: Math.PI / 2 } }));
      expect(() => kernel.sweepChain(normal, 3, loop)).toThrow(/self-intersect/);
    } finally {
      kernel.disposeShape(shape);
      if (clockwise) kernel.disposeShape(clockwise);
    }
  });

  it("models one hollow Sweep with concentric walls through tangent joins", () => {
    const normal = { x: 0, y: 0, z: 1 };
    const point = (x: number, y: number) => ({ x, y, z: 0 });
    const route = [
      { start: point(-20, 0), end: point(0, 0) },
      { start: point(0, 0), end: point(20, 20), arc: { center: point(0, 20), angle: Math.PI / 2 } },
      { start: point(20, 20), end: point(20, 40) },
    ];
    const length = 40 + 10 * Math.PI;
    const wall = 0.65, outer = 3, inner = outer - wall;
    const area = Math.PI * (outer ** 2 - inner ** 2);
    const shape = kernel.sweepChain(normal, outer, route, wall);
    try {
      const mesh = kernel.tessellate(shape, meshOptions);
      expect(mesh.geometrySource).toBe("plainsolid");
      expect(mesh.geometryAssertions).toMatchObject({ valid: true, solidCount: 1 });
      expect(mesh.geometryAssertions!.volume).toBeCloseTo(area * length, 8);
      expect(mesh.geometryAssertions!.surfaceArea).toBeCloseTo(2 * Math.PI * (outer + inner) * length + 2 * area, 8);
      const endRadii = Array.from({ length: mesh.positions.length / 3 }, (_, index) => {
        const offset = index * 3;
        return Math.abs(mesh.positions[offset] + 20) < 1e-6 ? Math.hypot(mesh.positions[offset + 1], mesh.positions[offset + 2]) : undefined;
      }).filter((value): value is number => value !== undefined);
      expect(Math.min(...endRadii)).toBeCloseTo(inner, 5);
      expect(Math.max(...endRadii)).toBeCloseTo(outer, 5);
      expect(validateMesh(mesh, false).shells).toBe(1);
      expect(() => kernel.sweepChain(normal, outer, route, 0)).toThrow(/wall thickness must be positive/);
      expect(() => kernel.sweepChain(normal, outer, route, outer)).toThrow(/leaving an open bore/);
    } finally {
      kernel.disposeShape(shape);
    }
  }, 20000);
});
