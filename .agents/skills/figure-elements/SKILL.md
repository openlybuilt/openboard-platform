---
name: figure-elements
description: Develop and review research-paper figures, diagrams, and tables in OpenBoard using the Figure & Table Guide and the app's existing canvas architecture.
---

# Figure and table elements

Use this skill when changing figure templates, diagram nodes, connectors, labels, table elements, or their export and editing behavior.

## Design goals

- Make the main claim or process understandable by scanning the figure, with little dependence on surrounding prose.
- Prefer one clear idea per figure. Keep the main diagram to essential steps and use a separate figure for secondary details.
- Use side-by-side rows when comparing methods or conditions.
- Keep labels concise and large enough to read at normal document scale. Use Arial or Helvetica, regular weight, and avoid all-caps labels.
- Default figure text, borders, and arrows to black. Use gray only for secondary information.
- Use thin borders and thin, straight connectors. Keep connectors short and close to the boxes they connect.
- Make box labels fit their shapes without excessive padding. Avoid shadows and decorative effects.
- Use color to group or distinguish meaningful parts. Prefer the guide's restrained palette when appropriate: blue `#1b76d2`, indigo `#483e8c`, and salmon `#dc8969`. Check contrast and do not use color as the only way to distinguish categories.
- Avoid unnecessary divider lines. When color blocks can express grouping clearly, use whitespace between the blocks.

## Diagram implementation in OpenBoard

- Add reusable diagram layouts in `src/flowcharts.ts`. Keep layout data separate from editor behavior and provide concise, meaningful labels.
- Use the existing figure templates as examples for node fills, typography, border weights, rounded corners, and spacing. Preserve regular Helvetica text, thin dark borders, and the established guide palette.
- Figure connector data supports solid, dashed, and dotted strokes, plus start and end arrowheads. Use unheaded connectors when the relationship is clear without a direction marker.
- Figure arrowhead geometry is rendered by `src/FigureArrowheads.tsx`. Keep marker shapes as explicit SVG geometry so filled triangle tips remain filled polygons. Keep marker positions aligned with the canvas zoom and viewport, and make sure each arrowhead type has a clear visual distinction.
- Keep connector shafts and node data compatible with the board's saved scene and existing editing interactions. When changing custom metadata, consider existing saved boards that may have older or missing metadata.
- When adding or changing an overlay, verify that it remains aligned while zooming, panning, moving connected shapes, and editing labels. Check image and file exports as well as the live canvas. Map overlay metadata into equivalent saved-scene shapes for thumbnails and exports when needed.
- Provide a small example layout that makes new line styles or arrowhead behavior easy to inspect without crowding the diagram.

## Table implementation

There is not yet a dedicated table component in the app. When building one:

- Omit all vertical rules.
- Use horizontal rules sparingly to distinguish the header and table boundaries.
- Leave comfortable vertical space between rows.
- Keep numeric columns the same width and center each column heading over its values.
- Bold only the best result within each column. Keep other values and headers regular weight.
- Use readable sans-serif type and avoid squeezing dense content into a small canvas area.

## Validation

- Run `pnpm build` after code changes.
- Open a representative example in the app and inspect the rendered result at a useful zoom level.
- Check solid, dashed, and dotted connectors and all supported start/end arrowheads when connector rendering changes.
- Verify text remains readable, box labels fit, and table rows and columns align when table behavior changes.
- Check save/reload and export paths for any newly rendered overlays or custom metadata.

## Reference

These conventions are adapted from the [Zhuang Liu Lab Figure & Table Guide](https://github.com/zlab-princeton-internal/figure-guide), especially its sections on fonts, diagrams, tables, and export. The guide is distributed under [CC BY 4.0](https://github.com/zlab-princeton-internal/figure-guide/blob/main/LICENSE). This skill paraphrases the guide and adapts it to OpenBoard.
