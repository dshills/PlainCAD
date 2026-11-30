# Built-in AI command planning

Open the existing AI dock and choose **Command agent**. Unlike the recipe modes,
this mode can propose creating and modifying project parameters, components,
sketch entities, dimensions and supported modeling features using the same typed
`cad.*` commands available to scripts and external agents.

Select Anthropic, OpenAI or Google and its configured model. **Focused** shares
the selected body, supported face, feature, sketch or parameter and its upstream
modeling inputs. With nothing selected it uses the active component. The provider
receives stable IDs, native body bounds and volumes, available planar face IDs,
relevant diagnostics, the prompt and recent conversation. Shared parameters carry
counts of dependent sketches and features outside the focus. For a proposal that
changes a shared expression or unit, PlainCAD shows this count before Apply.
Select the feature instead of the entire body to narrow the
history included in a complex project.

**Whole project** shares the complete editable JSON and is useful for small
designs that need coordinated changes. Review the scope before checking the
sharing box. Meshes and credentials stay local. Focused requests exclude unrelated
model geometry, project metadata, saved views, assembly joints and configurations.
Embedded STEP source cannot be sent in either mode. Changing the scope, project,
selection, active component, provider or model requires fresh sharing consent.

Describe the intended changes and choose **Generate command preview**. Ambiguous
requests produce a clarification without edits. Answer in the same input to ask
for a revised plan. A complete plan lists each command and its arguments, along
with warnings about shared parameters or destructive edits. Every operation and
the final result are validated locally by the browser's native geometry kernel. The proposed geometry
appears in the main viewport; the accepted document and Undo history are preserved
until you choose **Apply command plan**. Apply commits the whole plan as one Undo
step. Cancel, closing the mode, failure or a stale source preserves accepted CAD.

This is bounded planning rather than arbitrary code execution or an autonomous
background editor. The server supplies the trusted semantic command catalog;
provider responses cannot request imports, exports, UI actions, history changes,
capability tokens or arbitrary executable commands. New-object aliases connect
steps without invented IDs. Unsupported geometry or invalid dimensions produce
real diagnostics rather than successful unchanged geometry.

Current limits are twelve commands per proposal and 20 kB of shared context.
Focused mode lets a project of any supported size fit by narrowing the selection.
If the selection and its inputs exceed the budget, select a smaller target.
Native face summaries are capped at 32, with selected faces listed first and
omitted faces counted for the agent. The native preview validates the entire
project, including effects outside the shared view. Conversation and gateway
limits still apply. Local provider configuration is shared with the existing AI
modes. Static hosting does not include the optional AI gateway.
