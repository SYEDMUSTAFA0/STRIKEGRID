# STRIKEGRID visual-quality audit

## Diagnosis

The scene is technically rich but visually synthetic. Much of the world is assembled from beveled boxes, cylinders, planes, instanced foliage, procedural labels, emissive beacons, and color-coded materials. That gives strong readability and fast authoring, but not the irregularity, material breakup, weathering, construction logic, and scale cues expected of a modern military FPS.

### World and surfaces

- Asphalt/concrete/metal PBR sets are a good base, but three 1k material families cannot supply believable variation across a port, warehouse, depot, command facility, and exterior yard.
- Repetition and tiling are visible risks: procedural textures and repeated containers/props lack unique damage, dirt accumulation, edge wear, puddles, tire tracks, labels, welds, bolts, drainage, and debris patterns.
- Primitive geometry produces clean silhouettes and sharp transitions. Real industrial spaces need modular kits with believable wall thickness, doors, service access, cable trays, pipework, structural joints, and clutter.
- Emissive lights, bloom, colored beacons, and cinematic grading can make the scene attractive in screenshots while hiding weak physically motivated illumination.

### Lighting and shadows

Engine.ts uses a key light, map profiles, PMREM environment lighting, bloom, grade shader, and PCF soft shadows. This is a reasonable prototype stack. It is not yet a complete lighting solution: shadow quality is globally toggled, software GL disables important features, and many small props cast shadows. There is no evidence of baked GI/lightmaps, contact-rich local lighting, cascaded shadow strategy, volumetric atmosphere, reflection probes per interior, or a deliberate exposure calibration pass. The result is likely inconsistent shadow softness and flat interiors, especially around containers and buildings.

### Scale and placement

Player constants are human-scale (1.72 m eye height, 0.46 m radius), and GLB normalizers target human/vehicle dimensions. That is positive. However, the project contains assets with radically inconsistent raw dimensions and several generated props; normalization alone does not prove door widths, cover heights, sightline distances, vehicle clearance, stair risers, or interior proportions are correct. These need measured in-engine validation.

### Buildings and interiors

Sector 09 has authored warehouse, depot, command, checkpoint, container, and restriction-area concepts. The code registers collision/raycast geometry and has an enterable tactical building helper. The audit cannot certify the actual visual result because the browser surface hung before a scene inspection. From source, the structures are primarily procedural and therefore likely read as gameplay blocks with dressing rather than convincing occupied facilities. Interior lighting, ceiling services, furnishing, signage, and transitional spaces are the largest credibility gaps.

### Vehicles

The APC, MRAP, truck, and tank are the best art-direction assets in the repository. They have embedded textures and useful wheel/turret node names. World currently places APC/tank assets as static dressing in Sector 09; vehicle controller and wheel/turret helpers exist, but the military GLBs are not proven as fully drivable, collidable, damageable, or AI-integrated. Mixing them with stylized civilian cars and bikes weakens the military identity.

### First-person weapons

Weapons are largely generated as detailed procedural meshes and the weapon rig includes hand alignment, reload path points, recoil, ADS, muzzle/eject effects, and skins. This is a strong systems foundation. Believability still depends on proportions, contact between hands and grips, camera/weapon parallax, optic/sight alignment, animation timing, audio layering, and physically consistent materials. Those are not browser-verified here; generated geometry is unlikely to match the finish quality of a professional FPS weapon library.

### Menus/settings

The UI surface is extensive: title/deploy flow, map/weapon preview, profiles, auth, lobby, character selection, pause, debrief, HUD, scores, chat, voice, and touch controls. It is functionally ambitious. It risks feeling like a dashboard assembled around a prototype rather than a unified military product because the UX surface area is much larger than the proven gameplay loop. Accessibility, focus/pointer-lock transitions, failure states, loading progress, and responsive behavior need real-device testing.

## Bottom line

Previous improvements added systems and content breadth, but visual quality is bottlenecked by art-direction consistency, environment authored detail, material variation, and runtime proof. More assets alone will not solve it; a constrained Sector 09 art pass and a performance budget are required first.

