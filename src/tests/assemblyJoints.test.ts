import { appendProject } from "../persistence/appendProject";
import { createEmptyDocument } from "../cad/document/CadDocument";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { importProjectText } from "../persistence/importProject";
import { serializeProject } from "../persistence/exportProject";
import { assemblyJointIssues, leadJointMotion, matchingLeadJointFeatures, resolveAssemblyPlacements, withAssemblyJoint, withJointMotion, withoutAssemblyJoint } from "../cad/document/assemblyJoints";
import { leadScrewDimensions } from "../cad/hardware/leadScrewSettings";
import type { LeadScrewAssemblyJoint } from "../cad/document/schema";
import { resolveDocumentPlanes } from "../cad/sketch/planes";
import { evaluateParameters } from "../cad/parameters/expressionEvaluator";
import { withComponentPlacement, positionedDocument } from "../cad/document/componentPlacement";
import { rebuildDocument } from "../cad/features/rebuildGraph";
import { assemblyCollisions } from "../cad/features/assemblyCollisions";
import type { KernelAdapter, RenderMesh } from "../cad/kernel/KernelAdapter";
const load = () => importProjectText(readFileSync("src/persistence/fixtures/schema-v18.pcaddoc", "utf8"));
function placed(document = load()) { return resolveAssemblyPlacements(document, resolveDocumentPlanes(document, evaluateParameters(document.parameters).values).faces); }
describe("durable native assemblies", () => {
  it("round trips joint identities, keeps authored poses, aligns mating faces and follows a parent", () => {
    const document = load(); expect(serializeProject(importProjectText(serializeProject(document)))).toBe(serializeProject(document));
    expect(placed(document).components["second-component"].placement!.translation).toEqual([0, 0, 5]);
    expect(document.components["second-component"].placement!.translation).toEqual([0, 0, 10]);
    const moved = withComponentPlacement(document, "first-component", { translation: [20, 30, 40], rotation: [0, 0, Math.PI / 2] });
    const pose = placed(moved).components["second-component"].placement!;
    [20, 30, 45].forEach((expected, axis) => expect(pose.translation[axis]).toBeCloseTo(expected, 8)); expect(pose.rotation[2]).toBeCloseTo(Math.PI / 2);
  });
  it("accepts only a successful matching result when reading transient poses", () => {
    const document = load(), componentPlacements = { "second-component": { translation: [50, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } };
    expect(positionedDocument(document, { componentPlacements, success: false, documentId: document.id })).toBe(document);
    expect(positionedDocument(document, { componentPlacements, success: true, documentId: "old" })).toBe(document);
    expect(positionedDocument(document, { componentPlacements, success: true, documentId: document.id }).components["second-component"].placement!.translation).toEqual([50, 0, 0]);
  });
  it("does not dereference malformed sketch entries during assembly validation", () => {
    const document = load();
    expect(() => assemblyJointIssues({ ...document, sketches: { invalid: null } } as unknown as typeof document)).not.toThrow();
    expect(() => assemblyJointIssues({ ...document, sketches: { ...document.sketches, invalid: { projections: [null] } } } as unknown as typeof document)).not.toThrow();
  });
  it("copies complete assemblies with independent joints and refuses partial extraction", () => {
    const document = load(), copy = appendProject(createEmptyDocument("Inserted assembly"), document);
    expect(copy.document.assemblyJoints).toHaveLength(1);
    expect(copy.document.assemblyJoints![0].id).not.toBe(document.assemblyJoints![0].id);
    const joint = copy.document.assemblyJoints![0]; expect(placed(copy.document).components[joint.childComponentId].placement!.translation).toEqual([0, 0, 5]);
    expect(() => appendProject(createEmptyDocument("Part"), document, { componentId: "second-component" })).toThrow(/outside the selected component/);
  });
  it("drives signed slider and hinge motion about the parent mating face", () => {
    const slider = withJointMotion(load(), "fixture-joint", -3); expect(placed(slider).components["second-component"].placement!.translation).toEqual([0, 0, 2]);
    const document = load(), joint = document.assemblyJoints![0];
    if (joint.type === "screw") throw new Error("Expected planar fixture joint.");
    const hinge = { ...document, assemblyJoints: [{ ...joint, type: "hinge" as const, value: 90, minimum: -180, maximum: 180 }] };
    const pose = placed(hinge).components["second-component"].placement!; expect(pose.translation).toEqual([0, 0, 5]); expect(pose.rotation[2]).toBeCloseTo(Math.PI / 2);
    const rigid = { ...document, assemblyJoints: [{ ...joint, type: "rigid" as const, minimum: 0, maximum: 0 }] }; expect(placed(rigid).components["second-component"].placement!.translation).toEqual([0, 0, 5]);
  });
  it("couples angle to signed native lead and retains both world poses on detach", () => {
    const original = importProjectText(readFileSync("src/persistence/fixtures/schema-v29.pcaddoc", "utf8"));
    const screw = original.features[0], nut = original.features[1];
    if (screw.type !== "leadScrew" || nut.type !== "leadNut") throw new Error("Expected original lead parts.");
    const dimensions = leadScrewDimensions(screw, nut, evaluateParameters(original.parameters).values);
    expect(leadJointMotion(dimensions, -90)).toMatchObject({ lead: 8, offset: 6 });
    expect(leadJointMotion({ ...dimensions, hand: -1 }, -90).offset).toBe(2);
    expect(() => leadJointMotion(dimensions, -360)).toThrow(/past the modeled shaft/);
    const joint: LeadScrewAssemblyJoint = { id: "drive", name: "Nut drive", type: "screw", parentComponentId: screw.componentId!, childComponentId: nut.componentId!, screwFeatureId: screw.id, nutFeatureId: nut.id, value: -90, minimum: -180, maximum: 180 };
    const document = withAssemblyJoint(withComponentPlacement(original, joint.parentComponentId, { translation: [20, 10, 30], rotation: [0, Math.PI / 2, 0] }), joint);
    expect(() => resolveAssemblyPlacements(document, [])).toThrow(/requires native lead-part validation/);
    const restored = importProjectText(serializeProject(document));
    expect(restored.assemblyJoints?.[0]).toEqual(joint);
    const appended = appendProject(createEmptyDocument("Mechanism"), restored).document;
    const copied = appended.assemblyJoints?.[0];
    if (copied?.type !== "screw") throw new Error("Expected copied lead joint.");
    expect(matchingLeadJointFeatures(appended, copied).nut.screwFeatureId).toBe(copied.screwFeatureId);
    expect(copied.screwFeatureId).not.toBe(screw.id);
    const posed = resolveAssemblyPlacements(restored, [], () => dimensions);
    const follower = posed.components[joint.childComponentId].placement!;
    expect(follower.translation).toEqual([26, 10, 30]);
    expect(follower.rotation).toEqual([0, Math.PI / 2, 0]);
    const driver = posed.components[joint.parentComponentId].placement!;
    expect(driver.rotation).not.toEqual(follower.rotation);
    const detached = withoutAssemblyJoint(restored, joint, { [joint.parentComponentId]: driver, [joint.childComponentId]: follower });
    expect(detached.assemblyJoints).toEqual([]);
    expect(detached.components[joint.parentComponentId].placement).toEqual(driver);
    expect(detached.components[joint.childComponentId].placement).toEqual(follower);
  });
  it("preserves older planar assemblies and rejects screw drives declared before schema 29", () => {
    const fixture = JSON.parse(readFileSync("src/persistence/fixtures/schema-v29.pcaddoc", "utf8"));
    expect(() => importProjectText(JSON.stringify({ ...fixture, schemaVersion: 28 }))).toThrow(/require project schema 29/);
    expect(load().assemblyJoints).toEqual([{ ...JSON.parse(readFileSync("src/persistence/fixtures/schema-v18.pcaddoc", "utf8")).assemblyJoints[0] }]);
  });
  it("rejects unsafe imports, cycles, duplicate parents, invalid limits and lost faces", () => {
    const document = load(), joint = document.assemblyJoints![0];
    if (joint.type === "screw") throw new Error("Expected planar fixture joint.");
    expect(() => withJointMotion(document, joint.id, 21)).toThrow(/limits/);
    expect(assemblyJointIssues({ ...document, assemblyJoints: [joint, { ...joint, id: "duplicate" }] })[0].message).toMatch(/one joint/);
    expect(assemblyJointIssues({ ...document, assemblyJoints: [joint, { ...joint, id: "reverse", childComponentId: joint.parentComponentId, parentComponentId: joint.childComponentId }] })[0].message).toMatch(/cycle/);
    expect(() => placed({ ...document, assemblyJoints: [{ ...joint, sourceFaceId: "lost" }] })).toThrow(/lost or modified/);
    expect(() => importProjectText(JSON.stringify({ ...document, assemblyJoints: [{ ...joint, value: "3" }] }))).toThrow(/joint/);
    expect(rebuildDocument(document)).toMatchObject({ success: false, errors: expect.arrayContaining([expect.objectContaining({ message: expect.stringContaining("native solid geometry") })]) });
  });
  it("reports incomplete collision analysis without claiming verified clearance at the probe limit", () => {
    const document = load(), original = document.features[0], native = vi.fn(() => false);
    const components = { ...document.components }, features = [], bodies = new Map();
    for (let i = 0; i < 25; i++) {
      const id = `probe-${i}`; components[id] = { id, name: id }; features.push({ ...original, id, componentId: id });
      bodies.set(`body:${id}`, { shape: { id, kernelHandle: {} }, mesh: { id, bodyId: `body:${id}`, geometrySource: "opencascade", positions: [], normals: [], indices: [], bounds: { min: [0, 0, 0], max: [1, 1, 1] } } });
    }
    expect(assemblyCollisions({ ...document, components, features }, { hasCommonVolume: native } as unknown as KernelAdapter, bodies)).toEqual({ pairs: [], complete: false });
    expect(native).toHaveBeenCalledTimes(256);
  });
  it("never labels a broad-phase overlap as a native collision and skips touching boxes", () => {
    const document = load(), native = vi.fn(() => false);
    const mesh = (id: string, min: number[], max: number[]): RenderMesh => ({ id, bodyId: id, positions: [], normals: [], indices: [], bounds: { min: min as [number, number, number], max: max as [number, number, number] }, geometrySource: "opencascade" });
    const bodies = new Map([ ["body:first-solid", { shape: { id: "a", kernelHandle: {} }, mesh: mesh("a", [0, 0, 0], [20, 10, 5]) }], ["body:second-solid", { shape: { id: "b", kernelHandle: {} }, mesh: mesh("b", [0, 0, 2], [20, 10, 7]) }] ]);
    const kernel = { hasCommonVolume: native, nativeBounds: (shape: { id: string }) => bodies.get(shape.id === "a" ? "body:first-solid" : "body:second-solid")!.mesh.bounds } as unknown as KernelAdapter;
    expect(assemblyCollisions(document, kernel, bodies)).toEqual({ pairs: [], complete: true }); expect(native).toHaveBeenCalledTimes(1);
    native.mockReturnValue(true); expect(assemblyCollisions(document, kernel, bodies)).toEqual({ pairs: [["body:first-solid", "body:second-solid"]], complete: true });
    bodies.get("body:second-solid")!.mesh.bounds.min[2] = 5; native.mockClear(); expect(assemblyCollisions(document, kernel, bodies)).toEqual({ pairs: [], complete: true }); expect(native).not.toHaveBeenCalled();
  });
  it("uses native bounds even if the tessellated boxes are separated", () => {
    const document = load(), native = vi.fn(() => true);
    const bounds = (min: number, max: number) => ({ min: [min, 0, 0] as [number, number, number], max: [max, 1, 1] as [number, number, number] });
    const bodies = new Map(["first-solid", "second-solid"].map((id, index) => [`body:${id}`, {
      shape: { id, kernelHandle: {} }, mesh: { id, bodyId: `body:${id}`, positions: [], normals: [], indices: [], geometrySource: "opencascade" as const, bounds: bounds(index ? 0.6 : 0, index ? 1 : 0.5) },
    }]));
    const nativeBounds = vi.fn((shape: { id: string }) => shape.id === "first-solid" ? bounds(0, 0.7) : bounds(0.6, 1));
    const kernel = { hasCommonVolume: native, nativeBounds } as unknown as KernelAdapter;
    expect(assemblyCollisions(document, kernel, bodies)).toEqual({ pairs: [["body:first-solid", "body:second-solid"]], complete: true });
    expect(nativeBounds).toHaveBeenCalledTimes(2);
    expect(native).toHaveBeenCalledOnce();
    nativeBounds.mockImplementationOnce(() => { throw new Error("Bounds unavailable"); });
    expect(assemblyCollisions(document, kernel, bodies).pairs).toHaveLength(1);
  });
  it("preserves confirmed interference when another native pair cannot be checked", () => {
    const document = load();
    const third = { ...document.features[0], id: "third-solid", componentId: "third-component" };
    const components = { ...document.components, "third-component": { id: "third-component", name: "Third" } };
    const bodies = new Map(["third-solid", "first-solid", "second-solid"].map(id => [`body:${id}`, {
      shape: { id, kernelHandle: {} }, mesh: { id, bodyId: `body:${id}`, positions: [], normals: [], indices: [], geometrySource: "opencascade" as const,
        bounds: { min: [0, 0, 0] as [number, number, number], max: [1, 1, 1] as [number, number, number] } },
    }]));
    const kernel = { hasCommonVolume: (a: { id: string }) => { if (a.id === third.id) throw new Error("Unsupported native pair"); return true; } } as unknown as KernelAdapter;
    expect(assemblyCollisions({ ...document, components, features: [...document.features, third] }, kernel, bodies)).toEqual({
      pairs: [["body:first-solid", "body:second-solid"]], complete: false, incompletePair: ["body:third-solid", "body:first-solid"],
    });
  });
});
