# Plan

**Goal:** an offline-first tool for drawing rope systems and methods for professional mountain and cave rescue, with clear vector figures and printable instruction sheets. Force simulation may follow later as a separate module.

**Draw is good enough when** a user can create a clear multi-component rescue diagram and the matching method sheet entirely offline.

## Built

Symbol library with mountain and cave sets, ropes around sheaves with slack and knots, terrain, arrows, dimensions, text, magnifier insets, snapping, groups, layers, undo, copy between steps, generic and vendor-specific symbols, per-step highlights and faded previous positions, examples library, instruction sheet with equipment list, SVG/PNG/PDF/project files, autosave with earlier versions.

## Next

1. Put it in front of instructors: symbols, rope routing, printed output.
2. More products, and more makers. RIG, BASIC and ASCENSION are missing for want of a good photo.
3. Touch: two-finger pan and zoom on tablets.
4. Rope crossings with a visible over/under.
5. Performance with very large drawings (hundreds of items, dozens of steps).
6. Warn when the same design is open in two tabs. Today the last change wins.

## Later: Simulate

A separate mode and module that reads a drawing plus mechanical profiles kept outside the drawing model.

- Start with one narrow class of static, two-dimensional systems.
- Pure, deterministic solver, checked against hand calculations and published cases before it gets a UI.
- Inputs, assumptions and limits always shown next to results.
- Results are estimates. No safe/unsafe verdict. A qualified instructor reviews assumptions and presentation before release.
