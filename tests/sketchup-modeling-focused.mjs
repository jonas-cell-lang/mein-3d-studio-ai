import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

mkdirSync('test-results', { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', error => errors.push(error.stack || error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
await page.route('https://**/*', route => route.abort());

try {
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#viewport canvas', { timeout: 20000 });

  // Browser-Integration: Die tatsächlich geladene App verwendet dieselbe
  // getestete Layout-Engine für Ausrichten, Verteilen und feste Abstände.
  const layoutRuntime = await page.evaluate(() => {
    const engine = window.SILMOObjectLayout;
    if (!engine || typeof engine.calculateDeltas !== 'function') return { available: false };
    const bounds = [
      { min: { x: 0, y: 0, z: 0 }, max: { x: 2, y: 2, z: 2 } },
      { min: { x: 10, y: 0, z: 0 }, max: { x: 14, y: 2, z: 2 } },
      { min: { x: 18, y: 0, z: 0 }, max: { x: 20, y: 2, z: 2 } }
    ];
    return {
      available: true,
      align: engine.calculateDeltas(bounds, {
        axis: 'x', operation: 'align', mode: 'center', reference: 'first'
      }),
      distribute: engine.calculateDeltas(bounds, {
        axis: 'x', operation: 'distribute'
      }),
      fixedGap: engine.calculateDeltas(bounds, {
        axis: 'x', operation: 'gap', gap: 3
      })
    };
  });
  assert.equal(layoutRuntime.available, true, '3D-Objektanordnung wurde nicht in die Browser-App geladen');
  const groupTransformRuntime = await page.evaluate(() => {
    const api = window.SILMOObjectTransform;
    if (!api) return { available: false };
    const parent = new THREE.Group();
    parent.rotation.z = Math.PI / 2;
    parent.scale.set(2, 2, 2);
    const a = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    const b = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    parent.add(a, b);
    a.position.set(1, 0, 0); b.position.set(3, 1, 0);
    parent.updateMatrixWorld(true);
    const beforeA = a.getWorldPosition(new THREE.Vector3());
    const beforeB = b.getWorldPosition(new THREE.Vector3());
    const center = api.getWorldSelectionCenter([a, b], THREE);
    api.rotateAroundWorldCenter([a, b], 'z', Math.PI / 2, THREE);
    const afterA = a.getWorldPosition(new THREE.Vector3());
    const afterB = b.getWorldPosition(new THREE.Vector3());
    const expectedA = beforeA.clone().sub(center).applyAxisAngle(new THREE.Vector3(0,0,1), Math.PI/2).add(center);
    const expectedB = beforeB.clone().sub(center).applyAxisAngle(new THREE.Vector3(0,0,1), Math.PI/2).add(center);
    return { available: true, center: center.toArray(),
      errorA: afterA.distanceTo(expectedA), errorB: afterB.distanceTo(expectedB) };
  });
  assert.equal(groupTransformRuntime.available, true, 'Gruppentransformations-Engine fehlt');
  assert.ok(groupTransformRuntime.errorA < 1e-7 && groupTransformRuntime.errorB < 1e-7,
    'Gruppendrehung in Weltkoordinaten ist fehlerhaft: ' + JSON.stringify(groupTransformRuntime));

  assert.deepEqual(layoutRuntime.align, [0, -11, -18], 'Browser-Ausrichtung berechnet falsche Mittelpunkt-Verschiebungen');
  assert.deepEqual(layoutRuntime.distribute, [0, -2, 0], 'Browser-Verteilung berechnet keine gleichmässigen Lücken');
  assert.deepEqual(layoutRuntime.fixedGap, [0, -5, -6], 'Browser-Abstandswerkzeug berechnet falsche Abstände');
  const sharedTransformRuntime = await page.evaluate(() => {
    const api = window.SILMOObjectTransform;
    if (!api?.placeObjectOnWorldPlane || !api?.preserveWorldMinimumAfterTransform) return { available: false };
    const parent = new THREE.Group();
    parent.position.set(4, -3, 2);
    parent.rotation.set(0.2, 0.1, Math.PI / 4);
    parent.scale.set(2, 3, 4);
    const object = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshBasicMaterial());
    parent.add(object);
    object.position.set(1, 2, 3);
    parent.updateMatrixWorld(true);
    api.placeObjectOnWorldPlane(object, 'z', 0, THREE);
    const bedBottom = new THREE.Box3().setFromObject(object).min.z;
    object.scale.set(1.7, 0.8, 2.1);
    object.updateMatrixWorld(true);
    api.preserveWorldMinimumAfterTransform(object, 'z', bedBottom, THREE);
    const after = new THREE.Box3().setFromObject(object);
    const requestedPosition = new THREE.Vector3(-6, 9, 0);
    api.setObjectWorldPosition(object, requestedPosition, THREE);
    const actualPosition = object.getWorldPosition(new THREE.Vector3());
    return { available: true, bedBottom, afterBottom: after.min.z,
      positionError: actualPosition.distanceTo(requestedPosition) };
  });
  assert.equal(sharedTransformRuntime.available, true, 'Gemeinsame Welt-Transformationsfunktionen fehlen');
  assert.ok(Math.abs(sharedTransformRuntime.bedBottom) < 1e-8 &&
    Math.abs(sharedTransformRuntime.afterBottom) < 1e-8 && sharedTransformRuntime.positionError < 1e-8,
    'Druckbettkontakt geht bei Parent-Transformation oder Skalierung verloren: ' + JSON.stringify(sharedTransformRuntime));

  const hierarchySafetyRuntime = await page.evaluate(() => {
    const api = window.SILMOObjectTransform;
    const group = new THREE.Group();
    const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    child.position.set(2, 0, 0);
    group.add(child);
    group.updateMatrixWorld(true);
    api.rotateAroundWorldCenter([group, child], 'z', Math.PI / 2, THREE);
    const hierarchyPosition = child.getWorldPosition(new THREE.Vector3());
    const safe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    safe.position.set(-4, 0, 0);
    const scaledParent = new THREE.Group();
    scaledParent.scale.set(2, 3, 4);
    const constrained = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    constrained.position.set(2, 0, 0);
    scaledParent.add(constrained);
    scaledParent.updateMatrixWorld(true);
    safe.updateMatrixWorld(true);
    const before = safe.position.clone();
    let rejectedShear = false;
    try { api.rotateAroundWorldCenter([safe, constrained], 'z', Math.PI / 4, THREE); }
    catch (error) { rejectedShear = /Scherung/.test(error.message); }
    return { hierarchyPosition: hierarchyPosition.toArray(), rejectedShear,
      safeUnchanged: safe.position.distanceTo(before) < 1e-12 };
  });
  assert.ok(Math.abs(hierarchySafetyRuntime.hierarchyPosition[0]) < 1e-8 &&
    Math.abs(hierarchySafetyRuntime.hierarchyPosition[1] - 2) < 1e-8 &&
    hierarchySafetyRuntime.rejectedShear && hierarchySafetyRuntime.safeUnchanged,
    'Hierarchie- oder Scherungsschutz fehlgeschlagen: ' + JSON.stringify(hierarchySafetyRuntime));

  const parentTransformRuntime = await page.evaluate(() => {
    const parent = new THREE.Group();
    parent.rotation.z = Math.PI / 2;
    parent.scale.set(2, 3, 1);
    const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    parent.add(object);
    object.position.set(1, 2, 0);
    parent.updateMatrixWorld(true);
    const before = object.getWorldPosition(new THREE.Vector3());
    window.SILMOObjectLayout.applyWorldDelta(object, 'x', 2, THREE);
    const after = object.getWorldPosition(new THREE.Vector3());
    return { dx: after.x - before.x, dy: after.y - before.y, dz: after.z - before.z };
  });
  assert.ok(Math.abs(parentTransformRuntime.dx - 2) < 1e-8 &&
    Math.abs(parentTransformRuntime.dy) < 1e-8 &&
    Math.abs(parentTransformRuntime.dz) < 1e-8,
    'Weltachsen-Verschiebung wird in einer gedrehten/skalierten Gruppe falsch umgesetzt: ' +
      JSON.stringify(parentTransformRuntime));
  const worldMirrorRuntime = await page.evaluate(() => {
    const parent = new THREE.Group();
    parent.rotation.z = Math.PI / 2;
    parent.scale.set(2, 3, 1);
    const object = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    parent.add(object);
    object.position.set(2, 1, 0);
    parent.updateMatrixWorld(true);
    const before = object.getWorldPosition(new THREE.Vector3());
    const planeX = before.x + 4;
    window.SILMOObjectLayout.reflectObjectInWorldPlane(object, 'x', planeX, THREE);
    const after = object.getWorldPosition(new THREE.Vector3());
    const bounds = new THREE.Box3().setFromObject(object);
    return { before: before.toArray(), after: after.toArray(), planeX,
      mirroredCenterX: 2 * planeX - before.x, boundsFinite: bounds.min.toArray().every(Number.isFinite) };
  });
  assert.ok(Math.abs(worldMirrorRuntime.after[0] - worldMirrorRuntime.mirroredCenterX) < 1e-7 &&
    Math.abs(worldMirrorRuntime.after[1] - worldMirrorRuntime.before[1]) < 1e-7 &&
    Math.abs(worldMirrorRuntime.after[2] - worldMirrorRuntime.before[2]) < 1e-7 &&
    worldMirrorRuntime.boundsFinite,
    'Weltspiegelung unter transformiertem Parent ist fehlerhaft: ' + JSON.stringify(worldMirrorRuntime));


  // Shift-Achsenfang: Browser-Laufzeit muss die aktive Skizzenebene korrekt beschränken.
  const axisLockRuntime = await page.evaluate(() => {
    const constrain = window.SILMOInference?.constrainPointToPlaneAxis;
    if (typeof constrain !== 'function') return { available: false };
    return {
      available: true,
      xy: constrain([1, 2, 3], [4, 7, 3], [1, 0, 0], [0, 1, 0]),
      xz: constrain([1, 2, 3], [4, 7, 3], [1, 0, 0], [0, 0, 1]),
      yz: constrain([1, 2, 3], [4, 7, 6], [0, 1, 0], [0, 0, 1])
    };
  });
  assert.equal(axisLockRuntime.available, true, 'Shift-Achsenfang ist in der Browser-Laufzeit nicht geladen');
  assert.deepEqual(axisLockRuntime.xy, [1, 7, 3], 'XY-Achsenfang wählt nicht die dominante Bewegungsachse');
  assert.deepEqual(axisLockRuntime.xz, [4, 2, 3], 'XZ-Achsenfang wählt nicht die dominante Bewegungsachse');
  assert.deepEqual(axisLockRuntime.yz, [1, 7, 3], 'YZ-Achsenfang wählt nicht die dominante Bewegungsachse');

  // Echter Maus-/Tastatur-Ende-zu-Ende-Test: Shift während einer 2D-Linie halten.
  await page.locator('[data-tab="draw"]').click();
  await page.locator('#pane-draw-left .inner-tab-nav button').filter({ hasText: 'Skizzieren' }).click();
  // Zeichenebene bleibt ein technisches Auswahlfeld im Skizzenbereich; falls
  // ein Layout-Unterpanel es ausblendet, den DOM-Wert samt change-Event setzen.
  await page.locator('#sketchPlaneSelect').evaluate(el => {
    el.value = 'xy';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('#sketchTool').selectOption('line2d');
  await page.locator('#startSketch').click();
  await page.waitForTimeout(150);
  const axisDrag = await page.evaluate(() => ({
    start: window.__silmoSketchPointForTest(0.15, 0.15, 0),
    end: window.__silmoSketchPointForTest(0.75, 0.25, 0)
  }));
  assert.ok(axisDrag.start && axisDrag.end &&
    [axisDrag.start.x, axisDrag.start.y, axisDrag.end.x, axisDrag.end.y].every(Number.isFinite),
    'Shift-Achsenfang-Testpunkte sind nicht endlich: ' + JSON.stringify(axisDrag));
  const sketchCanvas = page.locator('#viewport canvas');
  const sketchRect = await sketchCanvas.boundingBox();
  assert.ok(sketchRect && sketchRect.width > 0 && sketchRect.height > 0, 'Zeichenfläche ist nicht sichtbar');
  for (const point of [axisDrag.start, axisDrag.end]) {
    assert.ok(point.x >= sketchRect.x && point.x <= sketchRect.x + sketchRect.width &&
      point.y >= sketchRect.y && point.y <= sketchRect.y + sketchRect.height,
      'Shift-Achsenfang-Testpunkt liegt ausserhalb der Zeichenfläche: ' + JSON.stringify({ point, sketchRect }));
  }
  await page.mouse.move(axisDrag.start.x, axisDrag.start.y);
  await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.mouse.move(axisDrag.end.x, axisDrag.end.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const axisDraftDuringDrag = await page.evaluate(() => window.__silmoSketchDraftPointsSnapshot?.());
  assert.equal(axisDraftDuringDrag?.type, 'line2d', 'Shift-Test hat keine 2D-Linie gezeichnet');
  assert.equal(axisDraftDuringDrag?.points?.length, 2, 'Shift-Test-Linie enthält nicht genau zwei Endpunkte');
  const [axisStart, axisEnd] = axisDraftDuringDrag.points;
  assert.ok(Math.abs(axisEnd[0] - axisStart[0]) > 0.2, 'Shift-Achsenfang hat die dominante X-Bewegung blockiert: ' + JSON.stringify(axisDraftDuringDrag));
  assert.ok(Math.abs(axisEnd[1] - axisStart[1]) < 1e-5, 'Shift-Achsenfang hat die Linie nicht auf der X-Achse gehalten: ' + JSON.stringify(axisDraftDuringDrag));
  await page.locator('#cancelSketch').click();

  // Ohne gedrückte Shift-Taste muss eine neue Linie wieder frei diagonal sein.
  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  const freeDrag = await page.evaluate(() => ({
    start: window.__silmoSketchPointForTest(0.15, 0.15, 0),
    end: window.__silmoSketchPointForTest(0.75, 0.25, 0)
  }));
  assert.ok(freeDrag.start && freeDrag.end, 'Freier Kontrolltest hat keine Zeichenpunkte erhalten');
  await page.mouse.move(freeDrag.start.x, freeDrag.start.y);
  await page.mouse.down();
  await page.mouse.move(freeDrag.end.x, freeDrag.end.y, { steps: 8 });
  await page.mouse.up();
  const freeDraft = await page.evaluate(() => window.__silmoSketchDraftPointsSnapshot?.());
  assert.equal(freeDraft?.type, 'line2d', 'Kontrolltest ohne Shift hat keine 2D-Linie gezeichnet');
  assert.equal(freeDraft?.points?.length, 2, 'Freie Kontrolllinie enthält nicht genau zwei Endpunkte');
  assert.ok(Math.abs(freeDraft.points[1][0] - freeDraft.points[0][0]) > 0.2,
    'Freie Kontrolllinie hat keine X-Bewegung: ' + JSON.stringify(freeDraft));
  assert.ok(Math.abs(freeDraft.points[1][1] - freeDraft.points[0][1]) > 0.02,
    'Shift-Achsenfang blieb fälschlich aktiv, obwohl Shift losgelassen wurde: ' + JSON.stringify(freeDraft));
  await page.locator('#cancelSketch').click();

  // Automatische Achsen-Ausrichtung: nahe an der U-Achse wird die Linie
  // ausgerichtet und grün markiert; ausserhalb des Winkelfensters bleibt sie frei.
  const snapSettings = await page.evaluate(() => {
    const ids = ['sketchSnapEnabled', 'sketchEndpointSnapEnabled', 'sketchMidpointSnapEnabled',
      'sketchEdgeProjectionSnapEnabled', 'sketchIntersectionSnapEnabled'];
    return Object.fromEntries(ids.map(id => [id, document.getElementById(id)?.checked ?? false]));
  });
  await page.evaluate(() => {
    for (const id of ['sketchSnapEnabled', 'sketchEndpointSnapEnabled', 'sketchMidpointSnapEnabled',
      'sketchEdgeProjectionSnapEnabled', 'sketchIntersectionSnapEnabled']) {
      const element = document.getElementById(id);
      if (element) { element.checked = false; element.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  });
  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  const inferredDrag = await page.evaluate(() => ({
    start: window.__silmoSketchPointForTest(0.15, 0.15, 0),
    end: window.__silmoSketchPointForTest(0.75, 0.17, 0)
  }));
  assert.ok(inferredDrag.start && inferredDrag.end, 'Automatische Achsen-Ausrichtung hat keine Testpunkte erhalten');
  await page.mouse.move(inferredDrag.start.x, inferredDrag.start.y);
  await page.mouse.down();
  await page.mouse.move(inferredDrag.end.x, inferredDrag.end.y, { steps: 8 });
  await page.mouse.up();
  const inferredDraft = await page.evaluate(() => ({
    draft: window.__silmoSketchDraftPointsSnapshot?.(),
    inference: window.__silmoAxisInferenceSnapshot?.()
  }));
  assert.equal(inferredDraft.draft?.type, 'line2d', 'Automatische Achsen-Ausrichtung hat keine 2D-Linie erzeugt');
  assert.ok(Math.abs(inferredDraft.draft.points[1][0] - inferredDraft.draft.points[0][0]) > 0.2,
    'Automatische Achsen-Ausrichtung hat die U-Bewegung blockiert: ' + JSON.stringify(inferredDraft));
  assert.ok(Math.abs(inferredDraft.draft.points[1][1] - inferredDraft.draft.points[0][1]) < 1e-5,
    'Eine fast horizontale Linie wurde nicht auf die U-Achse ausgerichtet: ' + JSON.stringify(inferredDraft));
  assert.equal(inferredDraft.inference.axis, 'u', 'Die Laufzeit hat die erkannte U-Achse nicht gemeldet');
  assert.equal(inferredDraft.inference.previewColor, 0x22c55e,
    'Die automatische Achsenausrichtung wird nicht durch die grüne Vorschau angezeigt');
  await page.locator('#cancelSketch').click();

  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  const unalignedDrag = await page.evaluate(() => ({
    start: window.__silmoSketchPointForTest(0.15, 0.15, 0),
    end: window.__silmoSketchPointForTest(0.75, 0.25, 0)
  }));
  assert.ok(unalignedDrag.start && unalignedDrag.end, 'Freier Winkel-Kontrolltest hat keine Testpunkte erhalten');
  await page.mouse.move(unalignedDrag.start.x, unalignedDrag.start.y);
  await page.mouse.down();
  await page.mouse.move(unalignedDrag.end.x, unalignedDrag.end.y, { steps: 8 });
  await page.mouse.up();
  const unalignedDraft = await page.evaluate(() => ({
    draft: window.__silmoSketchDraftPointsSnapshot?.(),
    inference: window.__silmoAxisInferenceSnapshot?.()
  }));
  assert.equal(unalignedDraft.inference.axis, undefined,
    'Eine deutlich diagonale Linie wurde fälschlich auf eine Achse ausgerichtet: ' + JSON.stringify(unalignedDraft));
  assert.ok(Math.abs(unalignedDraft.draft.points[1][1] - unalignedDraft.draft.points[0][1]) > 0.05,
    'Eine freie diagonale Linie wurde unerwartet verändert: ' + JSON.stringify(unalignedDraft));
  assert.equal(unalignedDraft.inference.previewColor, 0x53d8e8,
    'Die freie Linienvorschau hat nach Ende der Achsennähe nicht zur Standardfarbe zurückgeschaltet');
  await page.locator('#cancelSketch').click();

  // Referenzkanten-Inferenz: nahe an einer sichtbaren Modellkante werden
  // parallele und senkrechte Linienrichtungen automatisch ausgerichtet.
  const axisReferenceFixture = await page.evaluate(() => window.__silmoCreateAxisReferenceFixture?.());
  assert.ok(axisReferenceFixture?.id, 'Sichtbare Referenzkante für die Achsen-Inferenz fehlt');

  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  await page.mouse.move(axisReferenceFixture.parallelStart.x, axisReferenceFixture.parallelStart.y);
  await page.mouse.down();
  await page.mouse.move(axisReferenceFixture.parallelEnd.x, axisReferenceFixture.parallelEnd.y, { steps: 8 });
  await page.mouse.up();
  const parallelEdgeDraft = await page.evaluate(() => ({
    draft: window.__silmoSketchDraftPointsSnapshot?.(),
    inference: window.__silmoAxisInferenceSnapshot?.(),
    debug: window.__silmoReferenceEdgeInferenceSnapshot?.()
  }));
  console.log('SILMO-PARALLEL-EDGE-INFERENCE', JSON.stringify(parallelEdgeDraft));
  assert.equal(parallelEdgeDraft.inference.source, 'edge',
    'Die sichtbare Referenzkante wurde für die Parallel-Inferenz nicht verwendet: ' + JSON.stringify(parallelEdgeDraft));
  assert.equal(parallelEdgeDraft.inference.relation, 'parallel',
    'Die Linie wurde nicht parallel zur Referenzkante ausgerichtet: ' + JSON.stringify(parallelEdgeDraft));
  const referenceDirection = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
  const parallelDelta = parallelEdgeDraft.draft.points[1].map((value, axis) =>
    value - parallelEdgeDraft.draft.points[0][axis]);
  assert.ok(Math.abs(parallelDelta[0] * referenceDirection[1] -
    parallelDelta[1] * referenceDirection[0]) < 1e-5,
    'Die Linienvorschau wurde nicht parallel zur schrägen Referenzkante ausgerichtet: ' + JSON.stringify(parallelEdgeDraft));
  assert.equal(parallelEdgeDraft.inference.previewColor, 0x22c55e,
    'Die Referenzkanten-Ausrichtung wird nicht grün hervorgehoben');

  // Werkzeugwechsel während einer aktiven Skizze muss den alten
  // Inferenzzustand, die Vorschau und einen Fangmarker verwerfen.
  await page.locator('#sketchTool').selectOption('rectangle');
  const afterToolChange = await page.evaluate(() => ({
    inference: window.__silmoAxisInferenceSnapshot?.(),
    snap: window.__silmoEndpointSnapSnapshot?.(),
    draft: window.__silmoSketchDraftPointsSnapshot?.()
  }));
  assert.equal(afterToolChange.inference?.source, undefined,
    'Werkzeugwechsel hat eine alte Referenzkanten-Inferenz behalten: ' + JSON.stringify(afterToolChange));
  assert.equal(afterToolChange.inference?.previewColor, null,
    'Werkzeugwechsel hat eine alte Vorschau-Farbe behalten: ' + JSON.stringify(afterToolChange));
  assert.equal(afterToolChange.snap?.visible, false,
    'Werkzeugwechsel hat einen alten Fangmarker sichtbar gelassen: ' + JSON.stringify(afterToolChange));
  assert.equal(afterToolChange.draft, null,
    'Werkzeugwechsel hat den alten Skizzenentwurf nicht verworfen: ' + JSON.stringify(afterToolChange));
  await page.locator('#sketchTool').selectOption('line2d');
  await page.locator('#cancelSketch').click();

  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  await page.mouse.move(axisReferenceFixture.perpendicularStart.x, axisReferenceFixture.perpendicularStart.y);
  await page.mouse.down();
  await page.mouse.move(axisReferenceFixture.perpendicularEnd.x, axisReferenceFixture.perpendicularEnd.y, { steps: 8 });
  await page.mouse.up();
  const perpendicularEdgeDraft = await page.evaluate(() => ({
    draft: window.__silmoSketchDraftPointsSnapshot?.(),
    inference: window.__silmoAxisInferenceSnapshot?.(),
    debug: window.__silmoReferenceEdgeInferenceSnapshot?.()
  }));
  console.log('SILMO-PERPENDICULAR-EDGE-INFERENCE', JSON.stringify(perpendicularEdgeDraft));
  assert.equal(perpendicularEdgeDraft.inference.source, 'edge',
    'Die sichtbare Referenzkante wurde für die Senkrecht-Inferenz nicht verwendet: ' + JSON.stringify(perpendicularEdgeDraft));
  assert.equal(perpendicularEdgeDraft.inference.relation, 'perpendicular',
    'Die Linie wurde nicht senkrecht zur Referenzkante ausgerichtet: ' + JSON.stringify(perpendicularEdgeDraft));
  const perpendicularDelta = perpendicularEdgeDraft.draft.points[1].map((value, axis) =>
    value - perpendicularEdgeDraft.draft.points[0][axis]);
  assert.ok(Math.abs(perpendicularDelta[0] * referenceDirection[0] +
    perpendicularDelta[1] * referenceDirection[1]) < 1e-5,
    'Die Linienvorschau wurde nicht senkrecht zur schrägen Referenzkante ausgerichtet: ' + JSON.stringify(perpendicularEdgeDraft));
  assert.equal(perpendicularEdgeDraft.inference.previewColor, 0x22c55e,
    'Die Senkrecht-Ausrichtung wird nicht grün hervorgehoben');
  await page.locator('#cancelSketch').click();
  const afterCancel = await page.evaluate(() => ({
    inference: window.__silmoAxisInferenceSnapshot?.(),
    snap: window.__silmoEndpointSnapSnapshot?.()
  }));
  assert.equal(afterCancel.inference?.source, undefined,
    'Abbrechen hat den alten Inferenzzustand nicht zurückgesetzt: ' + JSON.stringify(afterCancel));
  assert.equal(afterCancel.inference?.previewColor, null,
    'Abbrechen hat eine alte Vorschau-Farbe behalten: ' + JSON.stringify(afterCancel));
  assert.equal(afterCancel.snap?.visible, false,
    'Abbrechen hat einen alten Fangmarker sichtbar gelassen: ' + JSON.stringify(afterCancel));

  // Ein Wechsel der Skizzenebene muss alte Fangkandidaten und Diagnosen verwerfen.
  await page.locator('#sketchPlaneSelect').evaluate(el => {
    el.value = 'xz';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const afterPlaneChange = await page.evaluate(() => ({
    inference: window.__silmoAxisInferenceSnapshot?.(),
    snap: window.__silmoEndpointSnapSnapshot?.()
  }));
  assert.equal(afterPlaneChange.inference?.source, undefined,
    'Ebenenwechsel hat eine alte Inferenz behalten: ' + JSON.stringify(afterPlaneChange));
  assert.equal(afterPlaneChange.snap?.visible, false,
    'Ebenenwechsel hat einen alten Fangmarker sichtbar gelassen: ' + JSON.stringify(afterPlaneChange));
  await page.locator('#sketchPlaneSelect').evaluate(el => {
    el.value = 'xy';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // Verdeckte Referenzkanten dürfen keine automatische Ausrichtung auslösen.
  const occluderId = await page.evaluate(id => window.__silmoAddAxisReferenceOccluder?.(id), axisReferenceFixture.id);
  assert.ok(occluderId, 'Verdeckungs-Testfläche konnte nicht erstellt werden');
  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  await page.mouse.move(axisReferenceFixture.parallelStart.x, axisReferenceFixture.parallelStart.y);
  await page.mouse.down();
  await page.mouse.move(axisReferenceFixture.parallelEnd.x, axisReferenceFixture.parallelEnd.y, { steps: 8 });
  await page.mouse.up();
  const hiddenReferenceDraft = await page.evaluate(() => ({
    draft: window.__silmoSketchDraftPointsSnapshot?.(),
    inference: window.__silmoAxisInferenceSnapshot?.(),
    debug: window.__silmoReferenceEdgeInferenceSnapshot?.()
  }));
  console.log('SILMO-HIDDEN-REFERENCE-EDGE', JSON.stringify(hiddenReferenceDraft));
  assert.ok(hiddenReferenceDraft.debug.visibilityRejected > 0,
    'Der Test hat keine verdeckten Referenzkanten tatsächlich zurückgewiesen: ' + JSON.stringify(hiddenReferenceDraft));
  assert.equal(hiddenReferenceDraft.debug.visibleCount, 0,
    'Mindestens eine vollständig verdeckte Referenzkante wurde als sichtbar akzeptiert: ' + JSON.stringify(hiddenReferenceDraft));
  assert.notEqual(hiddenReferenceDraft.inference?.source, 'edge',
    'Eine verdeckte Modellkante hat fälschlich eine Richtungs-Inferenz ausgelöst: ' + JSON.stringify(hiddenReferenceDraft));
  const hiddenDelta = hiddenReferenceDraft.draft.points[1].map((value, axis) =>
    value - hiddenReferenceDraft.draft.points[0][axis]);
  assert.ok(Math.abs(hiddenDelta[0]) > 0.2 && Math.abs(hiddenDelta[1]) > 0.02,
    'Die freie diagonale Linie wurde trotz verdeckter Referenzkante verändert: ' + JSON.stringify(hiddenReferenceDraft));
  await page.locator('#cancelSketch').click();
  await page.evaluate(id => window.__silmoRemoveAxisReferenceOccluder?.(id), occluderId);

  // Zusammenspiel Shift + sichtbare Referenzkante: Shift muss die
  // automatische Parallel-/Senkrecht-Inferenz bewusst übersteuern.
  await page.locator('#startSketch').click();
  await page.waitForTimeout(120);
  await page.mouse.move(axisReferenceFixture.parallelStart.x, axisReferenceFixture.parallelStart.y);
  await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.mouse.move(axisReferenceFixture.parallelEnd.x, axisReferenceFixture.parallelEnd.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const shiftWithReferenceDraft = await page.evaluate(() => ({
    draft: window.__silmoSketchDraftPointsSnapshot?.(),
    inference: window.__silmoAxisInferenceSnapshot?.()
  }));
  console.log('SILMO-SHIFT-EDGE-INFERENCE-PRIORITY', JSON.stringify(shiftWithReferenceDraft));
  assert.equal(shiftWithReferenceDraft.draft?.type, 'line2d',
    'Shift+Referenzkanten-Test hat keine 2D-Linie erzeugt: ' + JSON.stringify(shiftWithReferenceDraft));
  assert.equal(shiftWithReferenceDraft.inference?.source, undefined,
    'Die automatische Referenzkanten-Inferenz hat Shift nicht respektiert: ' + JSON.stringify(shiftWithReferenceDraft));
  const shiftReferenceDelta = shiftWithReferenceDraft.draft.points[1].map((value, axis) =>
    value - shiftWithReferenceDraft.draft.points[0][axis]);
  assert.ok(Math.abs(shiftReferenceDelta[0]) > 0.2 &&
    Math.abs(shiftReferenceDelta[1]) < 1e-5,
    'Shift hat die Linie nicht auf die dominante U-Achse beschränkt: ' + JSON.stringify(shiftWithReferenceDraft));
  await page.locator('#cancelSketch').click();
  await page.evaluate(id => window.__silmoRemoveAxisReferenceFixture?.(id), axisReferenceFixture.id);

  await page.evaluate(settings => {
    for (const [id, checked] of Object.entries(settings)) {
      const element = document.getElementById(id);
      if (element) { element.checked = checked; element.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  }, snapSettings);

  await page.locator('[data-tab="create"]').click();
  assert.equal((await page.locator('[data-tab="create"]').innerText()).trim(), 'Modellieren', 'Hauptreiter ist nicht als Modellieren beschriftet');
  assert.equal(await page.locator('#pane-create-left #booleanUnion').count(), 0, 'Boolesche CAD-Funktion befindet sich noch im normalen Modellierbereich');
  // Der neue Ein/Aus-Schalter blendet Spezialfunktionen wirklich aus und wieder ein.
  assert.match(await page.locator('#modeToggle').innerText(), /AUS/, 'Erweiterte Funktionen sind nicht standardmässig ausgeschaltet');
  assert.equal(await page.locator('#addOcctBox').isVisible(), false, 'OCCT-Spezialwerkzeug ist im Normalmodus sichtbar');
  assert.equal(await page.locator('#createContourFrame').isVisible(), false, 'Hohlrahmen-Werkzeug ist im Normalmodus sichtbar');
  assert.equal(await page.locator('#subtractSelected').isVisible(), false, 'Subtraktionswerkzeug ist im Normalmodus sichtbar');
  assert.equal(await page.locator('#occtFilletPanel').isVisible(), false, 'Alte OCCT-Flächen- und Kantenbearbeitung ist im Normalmodus sichtbar');
  await page.locator('#modeToggle').click();
  assert.match(await page.locator('#modeToggle').innerText(), /EIN/, 'Schalter zeigt den eingeschalteten Zustand nicht');
  await page.locator('[data-tab="create"]').click();
  const occtState = await page.locator('#addOcctBox').evaluate(el => ({ elementClass: el.className, bodyClass: document.body.className, display: getComputedStyle(el).display, visibility: getComputedStyle(el).visibility, paneClass: el.closest('.tab-pane')?.className, parentClass: el.parentElement?.className }));
  console.log('OCCT-SCHALTER-DIAGNOSE', JSON.stringify(occtState));
  assert.equal(await page.locator('#addOcctBox').isVisible(), true, 'OCCT-Spezialwerkzeug wird beim Einschalten im Modellieren-Reiter nicht eingeblendet: ' + JSON.stringify(occtState));
  assert.equal(await page.locator('#occtFilletPanel').isVisible(), true, 'OCCT-Flächen- und Kantenbearbeitung wird beim Einschalten nicht eingeblendet');

  // Native OCCT-Flächenauswahl: Hover-Vorschau, direkter 3D-Klick und
  // dauerhafte Auswahl müssen dieselbe echte B-Rep-Fläche verwenden.
  const previousOcctShapeId = await page.evaluate(() => window.__silmoOcctLastCreated?.shapeId ?? null);
  await page.locator('#addOcctBox').click();
  await page.waitForFunction(previousId => {
    const currentId = window.__silmoOcctLastCreated?.shapeId;
    return Number.isInteger(currentId) && currentId > 0 && currentId !== previousId;
  }, previousOcctShapeId, { timeout: 20000 });
  await page.locator('#loadOcctEdges').click();
  await page.waitForFunction(() => {
    const overlay = window.__silmoOcctFaceOverlay;
    return overlay?.group?.children?.length > 0 &&
      overlay.faces?.length === overlay.group.children.length;
  }, null, { timeout: 20000 });
  // Frühere Testkörper dürfen die native Zielfläche nicht zufällig verdecken.
  // Die Verdeckung wird separat mit einem absichtlichen Testkörper geprüft.
  const nativeOcctObjectId = await page.evaluate(() =>
    window.__silmoOcctFaceOverlay?.sourceMesh?.uuid || null);
  assert.ok(nativeOcctObjectId, 'Native OCCT-Testkörper besitzt keine Szenen-ID');
  const nativeOcctObjectIsolated = await page.evaluate(id =>
    window.__silmoIsolateModelingObjectForTest(id), nativeOcctObjectId);
  assert.equal(nativeOcctObjectIsolated, true,
    'Native OCCT-Testkörper konnte nicht von früheren Testobjekten isoliert werden');
  await page.locator('#toggleOcctFacePick').click();
  const nativeFacePoint = await page.evaluate(() => {
    const points = window.__silmoOcctPushPullDragTestPoints?.();
    if (!points?.start) return points;
    const overlay = window.__silmoOcctFaceOverlay;
    if (overlay) {
      overlay.selectedIndex = null;
      overlay.hoveredIndex = null;
    }
    return points.start;
  });
  assert.ok(nativeFacePoint && Number.isFinite(nativeFacePoint.x) &&
    Number.isFinite(nativeFacePoint.y),
    'Keine tatsächlich sichtbare OCCT-Fläche für den 3D-Hover-Test gefunden: ' + JSON.stringify(nativeFacePoint));
  await page.mouse.move(nativeFacePoint.x, nativeFacePoint.y);
  await page.waitForFunction(() =>
    Number.isInteger(window.__silmoOcctFaceOverlay?.hoveredIndex), null, { timeout: 5000 });
  const hoveredFaceIndex = await page.evaluate(() => window.__silmoOcctFaceOverlay.hoveredIndex);
  assert.ok(hoveredFaceIndex >= 0, 'Hover-Vorschau hat keine native B-Rep-Fläche erkannt');
  await page.mouse.click(nativeFacePoint.x, nativeFacePoint.y);
  const selectedFaceState = await page.evaluate(() => ({
    selectedIndex: window.__silmoOcctFaceOverlay?.selectedIndex,
    hoveredIndex: window.__silmoOcctFaceOverlay?.hoveredIndex,
    listValue: document.querySelector('#occtFaceList')?.value
  }));
  assert.equal(selectedFaceState.selectedIndex, hoveredFaceIndex,
    '3D-Klick hat nicht dieselbe native Fläche ausgewählt wie die Hover-Vorschau');
  assert.equal(selectedFaceState.hoveredIndex, null, 'Hover-Zustand wurde nach der Auswahl nicht zurückgesetzt');
  assert.equal(selectedFaceState.listValue, String(hoveredFaceIndex),
    'Native Flächenliste wurde nach dem 3D-Klick nicht synchronisiert');
  await page.mouse.move(2, 2);
  await page.waitForFunction(() =>
    window.__silmoOcctFaceOverlay?.hoveredIndex === null, null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => window.__silmoOcctFaceOverlay.selectedIndex), hoveredFaceIndex,
    'Die dauerhafte Flächenauswahl ging beim Verlassen des Viewports verloren');
  await page.locator('#toggleOcctFacePick').click();
  assert.equal(await page.evaluate(() => window.__silmoModelingTestSnapshot().selectedId), nativeOcctObjectId,
    'Der native OCCT-Testkörper ist nach der Flächenauswahl nicht mehr ausgewählt');
  // Löschen liegt im Bearbeiten-Reiter; die Navigation verschiebt die Schaltfläche dorthin.
  await page.locator('[data-tab="edit"]').click();
  await page.locator('#delete').click();
  await page.waitForFunction(id =>
    !window.__silmoModelingTestSnapshot().objects.some(object => object.id === id),
    nativeOcctObjectId, { timeout: 5000 });
  const nativeOcctObjectsRestored = await page.evaluate(() =>
    window.__silmoRestoreModelingObjectsForTest());
  assert.equal(nativeOcctObjectsRestored, true,
    'Vorhandene Modellobjekte wurden nach dem isolierten OCCT-Test nicht wiederhergestellt');

  await page.locator('[data-tab="draw"]').click();
  await page.locator('#pane-draw-right .inner-tab-nav button').filter({ hasText: 'Kontur' }).click();
  const wallGroup = page.locator('#pane-draw-right details.cad-group').filter({ hasText: 'Wand und Kontur bearbeiten' });
  if (!(await wallGroup.evaluate(el => el.open))) await wallGroup.locator('summary').click();
  assert.equal(await page.locator('#createContourFrame').isVisible(), true, 'Hohlrahmen-Werkzeug wird beim Einschalten im Eigenschaftenbereich Kontur nicht eingeblendet');
  assert.equal(await page.locator('#subtractSelected').isVisible(), true, 'Subtraktionswerkzeug wird beim Einschalten im Zeichnen-Reiter nicht eingeblendet');
  await page.locator('#modeToggle').click();
  await page.locator('[data-tab="create"]').click();
  assert.equal(await page.locator('#addOcctBox').isVisible(), false, 'OCCT-Spezialwerkzeug wird beim Ausschalten nicht ausgeblendet');
  assert.equal(await page.locator('#occtFilletPanel').isVisible(), false, 'OCCT-Flächen- und Kantenbearbeitung bleibt nach Ausschalten sichtbar');
  await page.locator('[data-tab="draw"]').click();
  assert.equal(await page.locator('#createContourFrame').isVisible(), false, 'Hohlrahmen-Werkzeug bleibt nach Ausschalten sichtbar');
  assert.equal(await page.locator('#subtractSelected').isVisible(), false, 'Subtraktionswerkzeug bleibt nach Ausschalten sichtbar');


  // Erweiterte CAD-Funktionen bleiben erreichbar, sind aber standardmässig im Expertenbereich.
  await page.locator('#expertCenterToggle').click();
  await page.locator('[data-tab="expert"]').waitFor({ state: 'visible' });
  const advancedCad = page.locator('#pane-expert-left details.advanced-cad-tools');
  await advancedCad.locator('summary').click();
  for (const id of ['booleanUnion', 'booleanSubtract', 'booleanIntersect', 'booleanSeparate']) {
    assert.equal(await page.locator('#' + id).isVisible(), true, id + ' ist im Expertenbereich nicht erreichbar');
  }
  await page.locator('#expertCenterToggle').click();
  assert.match(await page.locator('#modeToggle').innerText(), /AUS/, 'Expertenzentrum schliessen setzt den Schalter nicht zurück');
  assert.equal(await page.locator('#addOcctBox').isVisible(), false, 'Spezialwerkzeug bleibt nach Schliessen des Expertenzentrums sichtbar');
  await page.locator('[data-tab="create"]').click();
  // Der Würfel wird im Bereich Modellieren erstellt; die Flächenauswahl liegt im Bereich Zeichnen.
  
  // 1) Zeichenebene auf einer seitlichen Modellfläche ausrichten.
  await page.locator('#addCube').click();
  const faceObject = await page.evaluate(() => window.__silmoModelingTestSnapshot().selectedId);
  const facePoint = await page.evaluate(id => window.__silmoFaceSketchTestPoint?.(id), faceObject);
  assert.ok(facePoint, 'Keine sichtbare seitliche Würfelfläche für den Flächentest gefunden');
  await page.locator('[data-tab="draw"]').click();
  await page.waitForFunction(() => document.querySelector('#pane-draw-left')?.classList.contains('active-pane'));
  // Das Werkzeug liegt im linken Zeichenbereich. Falls der Browser die verschachtelte
  // Unterregister-Navigation noch nicht sichtbar gerendert hat, wird der echte Button-Handler
  // direkt ausgelöst; die Flächenauswahl selbst wird anschliessend per Maus geprüft.
  await page.locator('#pickFaceSketchPlane').evaluate(el => el.click());
  await page.mouse.click(facePoint.x, facePoint.y);
  let faceFrame = await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.());
  console.log('FLÄCHENFANG-DIAGNOSE', JSON.stringify({ facePoint, faceFrame }));
  assert.equal(faceFrame?.active, true, 'Seitliche Modellfläche wurde nicht als Zeichenebene übernommen');
  assert.ok(Math.max(Math.abs(faceFrame.normal[0]), Math.abs(faceFrame.normal[1])) > 0.5, 'Flächennormale zeigt nicht auf eine seitliche Fläche: ' + JSON.stringify(faceFrame));
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  for (const axis of [faceFrame.u, faceFrame.v, faceFrame.normal]) {
    assert.ok(Math.abs(Math.hypot(...axis) - 1) < 1e-5, 'Flächenrahmen enthält keine normierte Achse: ' + JSON.stringify(faceFrame));
  }
  assert.ok(Math.abs(dot(faceFrame.u, faceFrame.v)) < 1e-5 &&
    Math.abs(dot(faceFrame.u, faceFrame.normal)) < 1e-5 &&
    Math.abs(dot(faceFrame.v, faceFrame.normal)) < 1e-5,
    'Flächenrahmen ist nicht orthogonal: ' + JSON.stringify(faceFrame));
  const handedness = dot([
    faceFrame.u[1] * faceFrame.v[2] - faceFrame.u[2] * faceFrame.v[1],
    faceFrame.u[2] * faceFrame.v[0] - faceFrame.u[0] * faceFrame.v[2],
    faceFrame.u[0] * faceFrame.v[1] - faceFrame.u[1] * faceFrame.v[0]
  ], faceFrame.normal);
  assert.ok(handedness > 1 - 1e-5, 'Flächenrahmen ist nicht rechtshändig: ' + JSON.stringify({ faceFrame, handedness }));
  // Flächenfang darf nur echte, nahezu koplanare Modellpunkte übernehmen.
  const planeMembership = await page.evaluate(() => {
    const frame = window.__silmoFaceSketchFrameSnapshot();
    const add = (a, b, scale) => a.map((value, index) => value + b[index] * scale);
    const onPlane = add(frame.origin, frame.u, window.SILMOUnits.mmToWorldUnits(12));
    const offPlane = add(onPlane, frame.normal, window.SILMOUnits.mmToWorldUnits(2));
    const localFarPoint = window.__silmoSketchClampPointForTest(
      window.SILMOUnits.mmToWorldUnits(500), window.SILMOUnits.mmToWorldUnits(-500), 0
    );
    return {
      onPlane: window.__silmoFacePlaneMembershipForTest(onPlane),
      offPlane: window.__silmoFacePlaneMembershipForTest(offPlane),
      localFarPoint,
      expected: window.SILMOUnits.mmToWorldUnits(500)
    };
  });
  assert.equal(planeMembership.onPlane, true, 'Ein Punkt auf der ausgewählten Modellfläche wurde als ausserhalb erkannt');
  assert.equal(planeMembership.offPlane, false, 'Ein Punkt 2 mm neben der Modellfläche wurde fälschlich als Fangziel akzeptiert');
  assert.ok(Math.abs(planeMembership.localFarPoint.x - planeMembership.expected) < 1e-8 &&
    Math.abs(planeMembership.localFarPoint.y + planeMembership.expected) < 1e-8,
    'Lokale Flächenkoordinaten wurden fälschlich an den Druckplattenrändern abgeschnitten: ' + JSON.stringify(planeMembership));
  const quaternionAxis = await page.evaluate(() => {
    const q = new THREE.Quaternion(...window.__silmoFaceSketchFrameSnapshot().quaternion);
    return new THREE.Vector3(0, 0, 1).applyQuaternion(q).toArray();
  });
  assert.ok(Math.hypot(
    quaternionAxis[0] - faceFrame.normal[0],
    quaternionAxis[1] - faceFrame.normal[1],
    quaternionAxis[2] - faceFrame.normal[2]
  ) < 1e-5, 'Extrusionsachse ist nicht korrekt auf die gewählte Fläche ausgerichtet');

  // Vollständiger Mini-Ablauf: Rechteck auf der gewählten Seitenfläche zeichnen
  // und als Körper extrudieren. Die Dicke muss entlang der Flächennormalen liegen.
  await page.locator('#pane-draw-left .inner-tab-nav button').filter({ hasText: 'Skizzieren' }).click();
  await page.locator('#pane-draw-right .inner-tab-nav button').filter({ hasText: 'Werkzeug' }).click();
  await page.locator('#sketchTool').selectOption('rectangle');
  await page.locator('#startSketch').click();
  await page.waitForTimeout(700);
  assert.equal(await page.locator('#sketchEndpointSnapEnabled').isChecked(), true, 'Eckpunktfang ist nicht standardmässig aktiviert');
  assert.equal(await page.locator('#sketchIntersectionSnapEnabled').isChecked(), false, 'Optionaler Schnittpunktfang ist standardmässig eingeschaltet');
  await page.locator('#sketchIntersectionSnapEnabled').check();
  assert.equal((await page.evaluate(() => window.__silmoEndpointSnapSnapshot?.()))?.intersectionSnapEnabled, true,
    'Schnittpunktfang wird nach dem Einschalten im Laufzeitstatus nicht als aktiviert gemeldet');
  const intersectionRuntime = await page.evaluate(() => {
    const find = window.SILMOInference?.findSegmentIntersections;
    if (typeof find !== 'function') return { available: false, intersections: [] };
    const horizontal = {
      start: { screenX: 0, screenY: 5, world: [0, 5, 0] },
      end: { screenX: 10, screenY: 5, world: [10, 5, 0] }
    };
    const vertical = {
      start: { screenX: 5, screenY: 0, world: [5, 0, 0] },
      end: { screenX: 5, screenY: 10, world: [5, 10, 0] }
    };
    const intersections = find([horizontal, vertical], { maxWorldSeparation: 0.0001 });
    return { available: true, intersections };
  });
  assert.equal(intersectionRuntime.available, true, 'Schnittpunkt-Erkennung ist im Browser nicht geladen');
  assert.equal(intersectionRuntime.intersections.length, 1,
    'Browser-Laufzeit erkennt den Kreuzungspunkt zweier räumlich passender Modellkanten nicht: ' + JSON.stringify(intersectionRuntime));
  assert.ok(Math.hypot(
    intersectionRuntime.intersections[0].world[0] - 5,
    intersectionRuntime.intersections[0].world[1] - 5,
    intersectionRuntime.intersections[0].world[2]
  ) < 1e-8, 'Browser-Laufzeit liefert eine falsche Weltposition für den Schnittpunkt');
  await page.locator('#sketchIntersectionSnapEnabled').uncheck();
  const snapTarget = await page.evaluate(() => window.__silmoEndpointSnapTestPoint?.());
  assert.ok(snapTarget, 'Kein sichtbarer Eckpunkt auf der gewählten Zeichenfläche gefunden: ' + JSON.stringify(await page.evaluate(() => window.__silmoEndpointSnapSnapshot?.())));
  await page.mouse.move(snapTarget.x + 5, snapTarget.y + 4);
  await page.mouse.down();
  const snapState = await page.evaluate(() => ({
    state: window.__silmoEndpointSnapSnapshot?.(),
    start: window.__silmoSketchStartSnapshot?.()
  }));
  assert.equal(snapState.state?.visible, true, 'Eckpunktfang-Marker wird beim Einrasten nicht angezeigt');
  assert.ok(snapState.state?.snappedWorld && Math.hypot(
    snapState.state.snappedWorld[0] - snapTarget.world[0],
    snapState.state.snappedWorld[1] - snapTarget.world[1],
    snapState.state.snappedWorld[2] - snapTarget.world[2]
  ) < 1e-5, 'Zeichenstart wurde nicht auf den sichtbaren Modell-Eckpunkt eingerastet');
  await page.mouse.up();
  await page.locator('#cancelSketch').click();

  // Nach dem vorherigen cancelSketch ist die Flächenbindung absichtlich beendet.
  // Für den unabhängigen Kantenmitten-Test die Seitenfläche erneut wählen, damit
  // Kamera und Zeichenebene wieder frontal zur geprüften Modellkante stehen.
  const midpointFacePoint = await page.evaluate(id => window.__silmoFaceSketchTestPoint?.(id), faceObject);
  assert.ok(midpointFacePoint, 'Keine Seitenfläche für den Kantenmitten-Test gefunden');
  await page.locator('#pickFaceSketchPlane').click();
  await page.mouse.click(midpointFacePoint.x, midpointFacePoint.y);
  const midpointFaceFrame = await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.());
  assert.equal(midpointFaceFrame?.active, true, 'Seitenfläche wurde für den Kantenmitten-Test nicht aktiviert');

  // Separater Test für Kantenmitten: Eckpunktfang aus, Kantenmittefang an.
  await page.locator('#sketchEndpointSnapEnabled').uncheck();
  await page.locator('#sketchMidpointSnapEnabled').check();
  // Die aktive Zeichenebene und der Snap-Cache werden beim Start neu gesetzt.
  // Deshalb das Ziel erst nach dem Start aus der aktuellen Laufzeit bestimmen.
  await page.locator('#startSketch').click();
  await page.waitForTimeout(300);
  const midpointTarget = await page.evaluate(() => window.__silmoEndpointSnapTestPoint?.('midpoint'));
  assert.ok(midpointTarget, 'Keine sichtbare scharfe Kantenmitte auf der Zeichenfläche gefunden: ' + JSON.stringify(await page.evaluate(() => window.__silmoEndpointSnapSnapshot?.())));
  await page.mouse.move(midpointTarget.x + 4, midpointTarget.y + 3);
  await page.mouse.down();
  const midpointState = await page.evaluate(() => window.__silmoEndpointSnapSnapshot?.());
  assert.equal(midpointState?.visible, true, 'Kantenmittefang-Marker wird nicht angezeigt');
  assert.ok(midpointState.snappedWorld && Math.hypot(
    midpointState.snappedWorld[0] - midpointTarget.world[0],
    midpointState.snappedWorld[1] - midpointTarget.world[1],
    midpointState.snappedWorld[2] - midpointTarget.world[2]
  ) < 1e-5, 'Zeichenstart wurde nicht auf die Kantenmitte eingerastet');
  await page.mouse.up();
  await page.locator('#cancelSketch').click();
  await page.locator('#sketchEndpointSnapEnabled').check();
  await page.locator('#sketchMidpointSnapEnabled').uncheck();

  // cancelSketch setzt die Flächenmodus-Markierung zurück. Für diesen
  // unabhängigen Durchlauf wird die Seitenfläche deshalb erneut ausgewählt,
  // damit die getesteten Modellkanten tatsächlich in der Zeichenebene liegen.
  const edgeFacePoint = await page.evaluate(id => window.__silmoFaceSketchTestPoint?.(id), faceObject);
  assert.ok(edgeFacePoint, 'Keine Seitenfläche für den Kantenprojektionstest gefunden');
  await page.locator('#pickFaceSketchPlane').click();
  await page.mouse.click(edgeFacePoint.x, edgeFacePoint.y);
  const edgeFaceFrame = await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.());
  assert.equal(edgeFaceFrame?.active, true, 'Seitenfläche wurde für die Kantenprojektion nicht aktiviert');

  // Kantenprojektion: Eckpunkt- und Mittelpunktfang aus, Projektion auf eine
  // beliebige Position entlang einer sichtbaren Kante allein aktiv.
  await page.locator('#sketchEndpointSnapEnabled').uncheck();
  await page.locator('#sketchMidpointSnapEnabled').uncheck();
  await page.locator('#sketchEdgeProjectionSnapEnabled').check();
  await page.locator('#startSketch').click();
  await page.waitForTimeout(300);
  // startSketch kann die Kamera auf die Zeichenebene ausrichten. Das Testziel
  // deshalb erst danach berechnen, damit Mausposition und Projektion dieselbe
  // aktuelle Kamerapose verwenden.
  const edgeProjectionTarget = await page.evaluate(() => window.__silmoEndpointSnapTestSegment?.());
  assert.ok(edgeProjectionTarget?.visible, 'Keine sichtbare Modellkante für den Projektionstest gefunden: ' + JSON.stringify(edgeProjectionTarget));
  // Genau auf den bekannten Testpunkt zielen: Ein seitlicher Versatz entlang
  // der Kante verändert den korrekten Projektionsparameter und damit den Sollpunkt.
  await page.mouse.move(edgeProjectionTarget.x, edgeProjectionTarget.y);
  await page.mouse.down();
  const edgeProjectionState = await page.evaluate(() => window.__silmoEndpointSnapSnapshot?.());
  assert.equal(edgeProjectionState?.visible, true, 'Kantenprojektion zeigt keinen Fangmarker');
  const edgeProjectionError = edgeProjectionState.snappedWorld
    ? Math.hypot(
        edgeProjectionState.snappedWorld[0] - edgeProjectionTarget.world[0],
        edgeProjectionState.snappedWorld[1] - edgeProjectionTarget.world[1],
        edgeProjectionState.snappedWorld[2] - edgeProjectionTarget.world[2]
      )
    : Infinity;
  assert.ok(edgeProjectionError < 5e-5,
    'Zeichenstart wurde nicht auf die projizierte Position der Modellkante eingerastet: ' +
    JSON.stringify({ target: edgeProjectionTarget, snappedWorld: edgeProjectionState.snappedWorld, error: edgeProjectionError, debug: edgeProjectionState.debug }));
  await page.mouse.up();
  await page.locator('#cancelSketch').click();
  await page.locator('#sketchEndpointSnapEnabled').check();
  await page.locator('#sketchMidpointSnapEnabled').uncheck();
  await page.locator('#sketchEdgeProjectionSnapEnabled').uncheck();

  // Nach dem Snap-Test die aktuell sichtbare Seitenfläche neu bestimmen.
  // Der Kamerastand kann sich zwischen den beiden Skizzierdurchläufen unterscheiden.
  const extrusionFacePoint = await page.evaluate(id => window.__silmoFaceSketchTestPoint?.(id), faceObject);
  assert.ok(extrusionFacePoint, 'Keine aktuelle Seitenfläche für den Extrusionstest gefunden');
  await page.locator('#pickFaceSketchPlane').click();
  await page.mouse.click(extrusionFacePoint.x, extrusionFacePoint.y);
  faceFrame = await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.());
  assert.equal(faceFrame?.active, true, 'Seitenfläche wurde vor dem Extrusionstest nicht erneut ausgewählt');
  assert.ok(Math.abs(Math.hypot(...faceFrame.normal) - 1) < 1e-5, 'Ausgewählte Zeichenfläche besitzt keine gültige Einheitsnormale: ' + JSON.stringify(faceFrame));
  await page.locator('#startSketch').click();
  await page.waitForTimeout(500);
  const faceDrag = await page.evaluate(() => {
    const half = window.SILMOUnits.mmToWorldUnits(10);
    return {
      start: window.__silmoFaceSketchScreenPointForTest(-half, -half),
      end: window.__silmoFaceSketchScreenPointForTest(half, half)
    };
  });
  assert.ok(faceDrag.start && faceDrag.end, 'Zeichenpunkte auf der ausgewählten Modellfläche sind nicht sichtbar');
  await page.mouse.move(faceDrag.start.x, faceDrag.start.y);
  await page.mouse.down();
  await page.mouse.move(faceDrag.end.x, faceDrag.end.y, { steps: 8 });
  await page.mouse.up();
  await page.locator('#createSketchSolid').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#createSketchSolid').isDisabled(), false, 'Rechteck-Skizze auf der Seitenfläche wurde nicht abgeschlossen');
  await page.locator('#createSketchSolid').click();
  await page.waitForFunction(() => !!window.__silmoSketchSnapshot?.() || (document.getElementById('status')?.textContent || '').includes('Skizze konnte nicht erstellt'));
  const resultAfterExtrusion = await page.evaluate(() => ({ snapshot: window.__silmoSketchSnapshot?.() || null, status: document.getElementById('status')?.textContent || '', sketchStatus: document.getElementById('sketchStatus')?.textContent || '' }));
  assert.ok(resultAfterExtrusion.snapshot, 'Extrusion fehlgeschlagen. Status: ' + resultAfterExtrusion.status + ' | Skizze: ' + resultAfterExtrusion.sketchStatus);
  const extruded = resultAfterExtrusion.snapshot;
  assert.equal(extruded.type, 'rectangle', 'Falscher Skizzentyp wurde extrudiert');
  // __silmoSketchSnapshot liefert die Abmessungen bewusst im lokalen
  // Zeichenrahmen zurück: Breite entlang u, Tiefe entlang v, Extrusion entlang
  // der Flächennormale. Deshalb liegt die Extrusionsstrecke immer auf Index 2
  // und darf nicht mit der globalen XYZ-Achse der Normalen verwechselt werden.
  const frameNormalExtentIndex = 2;
  const extents = [extruded.actualWidthMM, extruded.actualDepthMM, extruded.actualHeightMM];
  console.log('SILMO-EXTRUSION-DIAG', JSON.stringify({ normal: faceFrame.normal, frameNormalExtentIndex, extents, extrusionMM: extruded.extrusionMM, actualWidthMM: extruded.actualWidthMM, actualDepthMM: extruded.actualDepthMM, actualHeightMM: extruded.actualHeightMM, faceFrameAfter: await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.()) }));
  assert.ok(
    Math.abs(extents[frameNormalExtentIndex] - extruded.extrusionMM) < 0.8,
    'Extrusion verläuft nicht entlang der ausgewählten Flächennormalen im lokalen Zeichenrahmen: ' + JSON.stringify({ normal: faceFrame.normal, extents, extrusionMM: extruded.extrusionMM, snapshot: extruded, faceFrameAfter: await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.()) })
  );
  // Gedrehte Seitenfläche: Welt-Normale, Zeichenrahmen und Extrusion müssen
  // der transformierten Modellfläche folgen (nicht einer globalen XYZ-Achse).
  // Andere Szenenobjekte könnten die gedrehte Testfläche überdecken. Für diesen
  // gezielten Geometrietest bleibt deshalb nur der Testwürfel in der Szene.
  const rotatedIsolationReady = await page.evaluate(id =>
    window.__silmoIsolateModelingObjectForTest?.(id) === true, faceObject);
  assert.equal(rotatedIsolationReady, true, 'Testwürfel konnte nicht für die gedrehte Flächenauswahl isoliert werden');
  // Die Szene wurde für diesen isolierten Undo-Test absichtlich reduziert.
  // Vorherige Verlaufsstände dürfen keine vor der Isolation entfernten Objekte zurückholen.
  const clearedHistory = await page.evaluate(() => window.__silmoClearHistoryForTest?.());
  assert.equal(clearedHistory?.undoCount, 0, 'Isolierter Test hat den Undo-Verlauf nicht geleert: ' + JSON.stringify(clearedHistory));
  assert.equal(clearedHistory?.redoCount, 0, 'Isolierter Test hat den Redo-Verlauf nicht geleert: ' + JSON.stringify(clearedHistory));
  const rotatedFixtureReady = await page.evaluate(id =>
    window.__silmoRotateObjectForTest?.(id, 'y', Math.PI / 6) === true, faceObject);
  assert.equal(rotatedFixtureReady, true, 'Testkörper konnte nicht kontrolliert um 30° gedreht werden');
  const rotatedFacePoint = await page.evaluate(id => window.__silmoFaceSketchTestPoint?.(id), faceObject);
  assert.ok(rotatedFacePoint, 'Gedrehte Modellfläche konnte nicht für den Test positioniert werden');
  await page.locator('#pickFaceSketchPlane').click();
  await page.mouse.click(rotatedFacePoint.x, rotatedFacePoint.y);
  const rotatedFrame = await page.evaluate(() => window.__silmoFaceSketchFrameSnapshot?.());
  assert.equal(rotatedFrame?.active, true, 'Gedrehte ebene Modellfläche wurde nicht erkannt');
  assert.ok(Math.abs(rotatedFrame.normal[0]) > 0.3 && Math.abs(rotatedFrame.normal[2]) > 0.3,
    'Flächennormale berücksichtigt die 30°-Drehung nicht: ' + JSON.stringify(rotatedFrame));
  assert.ok(Math.abs(rotatedFrame.normal[0] - rotatedFacePoint.normal[0]) < 1e-4 &&
    Math.abs(rotatedFrame.normal[2] - rotatedFacePoint.normal[2]) < 1e-4,
    'Erkannte Flächennormale stimmt nicht mit der transformierten Testfläche überein');

  await page.locator('#sketchTool').selectOption('rectangle');
  await page.locator('#startSketch').click();
  await page.waitForTimeout(450);
  const rotatedDrag = await page.evaluate(() => {
    const half = window.SILMOUnits.mmToWorldUnits(8);
    return {
      start: window.__silmoFaceSketchScreenPointForTest(-half, -half),
      end: window.__silmoFaceSketchScreenPointForTest(half, half)
    };
  });
  assert.ok(rotatedDrag.start && rotatedDrag.end, 'Skizzenpunkte auf der gedrehten Fläche sind nicht sichtbar');
  await page.mouse.move(rotatedDrag.start.x, rotatedDrag.start.y);
  await page.mouse.down();
  await page.mouse.move(rotatedDrag.end.x, rotatedDrag.end.y, { steps: 8 });
  await page.mouse.up();
  await page.locator('#createSketchSolid').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#createSketchSolid').isDisabled(), false,
    'Rechteck auf der gedrehten Fläche wurde nicht abgeschlossen');
  const countBeforeRotatedExtrusion = await page.evaluate(() => window.__silmoModelingTestSnapshot().objects.length);
  await page.locator('#createSketchSolid').click();
  await page.waitForFunction(() => !!window.__silmoSketchSnapshot?.());
  const rotatedExtrusion = await page.evaluate(() => window.__silmoSketchSnapshot?.());
  assert.ok(rotatedExtrusion, 'Extrusion auf gedrehter Fläche wurde nicht erstellt');
  const extrudedObjectId = await page.evaluate(() => window.__silmoModelingTestSnapshot?.().selectedId);
  assert.ok(extrudedObjectId, 'Extrusionskörper besitzt keine stabile Objekt-ID');
  const rotatedExtent = await page.evaluate(({ id, normal }) =>
    window.__silmoObjectExtentAlongDirectionForTest?.(id, normal),
    { id: extrudedObjectId, normal: rotatedFrame.normal });
  assert.ok(rotatedExtent && Math.abs(rotatedExtent.extentMM - rotatedExtrusion.extrusionMM) < 0.8,
    'Extrusion auf gedrehter Fläche verläuft nicht entlang ihrer Normalen: ' +
    JSON.stringify({ rotatedFrame, rotatedExtent, extrusionMM: rotatedExtrusion.extrusionMM }));

  // Undo/Redo prüft Objektanzahl und Skizzen-Metadaten. restoreState erzeugt bewusst neue Three.js-UUIDs, daher ist die alte ID nach Redo nicht stabil.
  const countAfterRotatedExtrusion = await page.evaluate(() => window.__silmoModelingTestSnapshot().objects.length);
  const rotatedExtrusionHistoryCapture = await page.evaluate(() => window.__silmoHistoryRecordDiagnosticsForTest?.());
  console.log('SILMO-ROTATED-EXTRUSION-HISTORY-CAPTURE', JSON.stringify({ countBeforeRotatedExtrusion, countAfterRotatedExtrusion, rotatedExtrusionHistoryCapture }));
  assert.equal(countAfterRotatedExtrusion, countBeforeRotatedExtrusion + 1,
    'Extrusion hat nicht genau einen neuen Modellkörper erzeugt');
  const historyImmediatelyBeforeUndo = await page.evaluate(() => ({ stats: window.__silmoHistoryStatsForTest?.(), stacks: window.__silmoHistoryDebugStateForTest?.(), capture: window.__silmoHistoryRecordDiagnosticsForTest?.(), recordLog: window.__silmoHistoryRecordLogForTest?.() }));
  const directUndoResult = await page.evaluate(() => window.__silmoUndoForTest?.());
  console.log('SILMO-DIRECT-UNDO-RESULT', JSON.stringify(directUndoResult));
  assert.equal(directUndoResult?.applied, true,
    'Direktes Undo ist fehlgeschlagen: ' + JSON.stringify(directUndoResult));
  await page.waitForFunction(id => !window.__silmoModelingTestSnapshot().objects.some(object => object.id === id), extrudedObjectId);
  const undoDiagnostics = await page.evaluate(() => ({ model: window.__silmoModelingTestSnapshot(), history: window.__silmoHistoryStatsForTest?.(), stacks: window.__silmoHistoryDebugStateForTest?.(), capture: window.__silmoHistoryRecordDiagnosticsForTest?.(), recordLog: window.__silmoHistoryRecordLogForTest?.() }));
  const afterExtrusionUndo = undoDiagnostics.model;
  console.log('SILMO-ROTATED-EXTRUSION-AFTER-UNDO', JSON.stringify(undoDiagnostics));
  assert.equal(afterExtrusionUndo.objects.some(object => object.id === extrudedObjectId), false,
    'Undo hat den neu extrudierten Körper nicht aus der Szene entfernt');
  assert.equal(afterExtrusionUndo.objects.length, countBeforeRotatedExtrusion,
    'Undo hat nicht genau einen Modellkörper entfernt. Vorher: ' + JSON.stringify(historyImmediatelyBeforeUndo) + ' | Danach: ' + JSON.stringify(undoDiagnostics));
  const historyAfterUndo = await page.evaluate(() => window.__silmoHistoryStatsForTest?.());
  assert.equal(historyAfterUndo?.redoCount, 1,
    'Undo hat keinen einzelnen Redo-Schritt hinterlassen: ' + JSON.stringify(historyAfterUndo));
  // Diagnose: Prüfen, ob ein Canvas-Klick den Redo-Verlauf unerwartet leert.
  await page.locator('#viewport canvas').click({ position: { x: 24, y: 24 } });
  const historyAfterCanvasFocus = await page.evaluate(() => window.__silmoHistoryStatsForTest?.());
  assert.equal(historyAfterCanvasFocus?.redoCount, 1,
    'Canvas-Fokus hat den Redo-Verlauf unerwartet geleert: ' + JSON.stringify(historyAfterCanvasFocus));
  await page.keyboard.press('Control+y');
  await page.waitForFunction(count => window.__silmoModelingTestSnapshot().objects.length === count, countAfterRotatedExtrusion, { timeout: 8000 });
  const afterExtrusionRedo = await page.evaluate(() => ({
    model: window.__silmoModelingTestSnapshot(),
    sketch: window.__silmoSketchSnapshot?.()
  }));
  assert.equal(afterExtrusionRedo.model.objects.length, countAfterRotatedExtrusion,
    'Redo hat nicht genau einen Modellkörper wiederhergestellt');
  assert.ok(afterExtrusionRedo.sketch, 'Redo hat keinen ausgewählten Skizzenkörper wiederhergestellt');
  assert.ok(afterExtrusionRedo.model.objects.some(object => object.hasSketch),
    'Redo hat die Skizzen-Metadaten im Modellzustand nicht wiederhergestellt');
  console.log('SILMO-ROTATED-FACE-UNDO-REDO', JSON.stringify({
    normal: rotatedFrame.normal, projectedExtentMM: rotatedExtent.extentMM,
    extrusionMM: rotatedExtrusion.extrusionMM, extrudedObjectId,
    countBefore: countBeforeRotatedExtrusion, countAfter: countAfterRotatedExtrusion
  }));
  const modelingObjectsRestored = await page.evaluate(() => window.__silmoRestoreModelingObjectsForTest?.() === true);
  assert.equal(modelingObjectsRestored, true, 'Ursprüngliche Szenenobjekte wurden nach dem Flächentest nicht wiederhergestellt');


  await page.locator('[data-tab="create"]').click();
  // Der folgende Escape-Test beendet den Zeichenmodus und setzt die Flächenauswahl zurück.

  // 2) Tastenkürzel: L, R und C starten das vorhandene Werkzeug; Escape beendet es.
  for (const [key, tool] of [['l', 'line2d'], ['r', 'rectangle'], ['c', 'circle']]) {
    await page.keyboard.press(key);
    assert.equal(await page.locator('#sketchTool').inputValue(), tool, key.toUpperCase() + ' wählt das falsche Werkzeug');
    assert.equal(await page.locator('#cancelSketch').isDisabled(), false, key.toUpperCase() + ' startet den Zeichenmodus nicht');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#cancelSketch').isDisabled(), true, 'Escape beendet den Zeichenmodus nicht');
  }

  // 2) Blaue Hover-Kontur: zwei getrennte Körper erzeugen und das nicht
  // ausgewählte, tatsächlich vorderste Objekt mit der Maus treffen.
  await page.locator('#addCube').click();
  await page.locator('#duplicate').click();
  const hoverPoint = await page.evaluate(() => window.__silmoHoverTestPoint?.());
  assert.ok(hoverPoint, 'Kein sichtbares, nicht ausgewähltes Testobjekt für die Hover-Kontur gefunden');
  assert.equal(hoverPoint.targetElement, 'CANVAS', 'Der berechnete Hover-Punkt liegt nicht direkt auf der 3D-Canvas: ' + JSON.stringify(hoverPoint));
  await page.mouse.move(hoverPoint.x, hoverPoint.y);
  await page.waitForFunction(() => window.__silmoHoverSnapshot?.().outlineVisible === true, null, { timeout: 5000 });
  const hoverState = await page.evaluate(() => window.__silmoHoverSnapshot());
  assert.equal(hoverState.objectId, hoverPoint.objectId, 'Die blaue Kontur gehört nicht zum Objekt unter dem Mauszeiger');
  assert.ok(Math.abs(hoverState.debug.pointerClient.x - hoverPoint.x) < 1 &&
    Math.abs(hoverState.debug.pointerClient.y - hoverPoint.y) < 1,
    'Die 3D-Canvas hat nicht die berechnete Mausposition erhalten: ' + JSON.stringify({ hoverPoint, pointerClient: hoverState.debug.pointerClient }));
  await page.screenshot({ path: 'test-results/sketchup-hover-preview.png', fullPage: true });
  await page.mouse.move(2, 2);
  await page.waitForFunction(() => window.__silmoHoverSnapshot?.().outlineVisible === false, null, { timeout: 3000 });

  // 3) Freies Objektziehen: Startposition vor und nach dem Maus-Drag vergleichen.
  await page.locator('#addCube').click();
  const before = await page.evaluate(() => window.__silmoModelingTestSnapshot());
  assert.ok(before.selectedId, 'Nach dem Erstellen ist kein Objekt ausgewählt');
  const dragPoint = await page.evaluate(id => window.__silmoModelingTestPoint(id), before.selectedId);
  assert.ok(dragPoint, 'Ausgewähltes Objekt liegt nicht im sichtbaren Viewport');
  const selectedBefore = before.objects.find(object => object.id === before.selectedId);
  await page.mouse.move(dragPoint.x, dragPoint.y);
  await page.mouse.down();
  await page.mouse.move(dragPoint.x + 75, dragPoint.y - 35, { steps: 8 });
  await page.mouse.up();
  const after = await page.evaluate(() => window.__silmoModelingTestSnapshot());
  const selectedAfter = after.objects.find(object => object.id === before.selectedId);
  assert.ok(selectedAfter, 'Gezogenes Objekt ist aus der Szene verschwunden');
  const movement = Math.hypot(
    selectedAfter.position.x - selectedBefore.position.x,
    selectedAfter.position.y - selectedBefore.position.y,
    selectedAfter.position.z - selectedBefore.position.z
  );
  assert.ok(movement > 0.05, 'Mausziehen hat die Objektposition nicht verändert');

  // Ende-zu-Ende-Test mit echten Mesh-Kanten: Zwei flache Quader kreuzen
  // sich in der XY-Zeichenebene. Der Fang muss den räumlich gemeinsamen
  // Schnittpunkt ihrer sichtbaren Oberkanten erkennen.
  await page.locator('[data-tab="draw"]').click();
  await page.locator('#pane-draw-right .inner-tab-nav button').filter({ hasText: 'Werkzeug' }).click();
  // Mehrere Fangarten gleichzeitig aktivieren: Die exakte Kantenkreuzung
  // muss gegenüber weiter entfernten Eckpunkten und Kantenmitten gewinnen.
  await page.locator('#sketchEndpointSnapEnabled').check();
  await page.locator('#sketchMidpointSnapEnabled').check();
  await page.locator('#sketchEdgeProjectionSnapEnabled').uncheck();
  await page.locator('#sketchIntersectionSnapEnabled').check();
  await page.locator('#startSketch').click();
  await page.waitForTimeout(500);
  const intersectionFixture = await page.evaluate(() => window.__silmoCreateIntersectionSnapFixture?.());
  assert.ok(intersectionFixture, 'Testkörper für den echten Schnittpunktfang konnten nicht erstellt werden');
  await page.mouse.move(intersectionFixture.x, intersectionFixture.y);
  await page.mouse.down();
  await page.waitForTimeout(100);
  const actualIntersectionSnap = await page.evaluate(() => window.__silmoEndpointSnapSnapshot?.());
  console.log('SILMO-ECHTER-SCHNITTPUNKT-DIAG', JSON.stringify({
    fixture: intersectionFixture,
    canvas: await page.locator('#viewport canvas').boundingBox(),
    snap: actualIntersectionSnap
  }));
  assert.equal(actualIntersectionSnap?.visible, true,
    'Kein Fangmarker am realen Kanten-Schnittpunkt: ' + JSON.stringify({ fixture: intersectionFixture, snap: actualIntersectionSnap }));
  assert.equal(actualIntersectionSnap.snappedKind, 'intersection',
    'Bei gleichzeitig aktivem Eckpunkt-, Kantenmitte- und Schnittpunktfang wurde nicht der Schnittpunkt gewählt: ' + JSON.stringify({ fixture: intersectionFixture, snap: actualIntersectionSnap }));
  assert.ok(actualIntersectionSnap.snappedWorld && Math.hypot(
    actualIntersectionSnap.snappedWorld[0] - intersectionFixture.expectedWorld[0],
    actualIntersectionSnap.snappedWorld[1] - intersectionFixture.expectedWorld[1],
    actualIntersectionSnap.snappedWorld[2] - intersectionFixture.expectedWorld[2]
  ) < 1e-5, 'Der echte Schnittpunktfang hat den geometrischen Schnittpunkt der beiden Modellkanten verfehlt: ' +
    JSON.stringify({ fixture: intersectionFixture, snap: actualIntersectionSnap }));
  await page.mouse.up();
  await page.locator('#cancelSketch').click();
  await page.evaluate(ids => window.__silmoRemoveIntersectionSnapFixture?.(ids), intersectionFixture.ids);
  await page.locator('#sketchIntersectionSnapEnabled').uncheck();
  await page.locator('#sketchEndpointSnapEnabled').check();
  await page.locator('#sketchMidpointSnapEnabled').check();
  await page.locator('[data-tab="create"]').click();


  // Mehrfach-Mesh-Laufzeittest: Kandidaten aus vielen getrennten Körpern
  // sammeln, in den Bildschirm projizieren und per Raycast auf Sichtbarkeit prüfen.
  const multiMeshFixture = await page.evaluate(() => window.__silmoCreateMultiMeshSnapFixture?.(36));
  assert.ok(multiMeshFixture?.ids?.length === 36,
    'Mehrfach-Mesh-Testkörper konnten nicht vollständig erstellt werden: ' + JSON.stringify(multiMeshFixture));
  const multiMeshSnap = await page.evaluate(() => {
    const visibilityBatch = window.__silmoEndpointSnapTestVisibilityBatch?.(12);
    const target = visibilityBatch?.firstVisible || null;
    const snapshot = window.__silmoEndpointSnapSnapshot?.();
    return { target, visibilityBatch, snapshot };
  });
  console.log('SILMO-MEHRFACH-MESH-FANGTEST', JSON.stringify({
    fixture: multiMeshFixture,
    target: multiMeshSnap.target,
    debug: multiMeshSnap.snapshot?.debug
  }));
  assert.ok(multiMeshSnap.snapshot?.debug?.meshCount >= 36,
    'Kandidaten-Sammlung hat nicht alle getrennten Meshes verarbeitet: ' + JSON.stringify(multiMeshSnap.snapshot?.debug));
  assert.ok(multiMeshSnap.snapshot?.candidateCount > 60,
    'Aus den getrennten Körpern wurden zu wenige Fangpunkte gesammelt: ' + JSON.stringify(multiMeshSnap.snapshot));
  assert.ok(multiMeshSnap.target,
    'Kein sichtbarer projizierter Eckpunkt aus der Mehrfach-Mesh-Szene gefunden: ' + JSON.stringify(multiMeshSnap.snapshot));
  assert.ok(multiMeshSnap.visibilityBatch?.testedCount >= 8 &&
    multiMeshSnap.snapshot.debug.visibilityChecks >= 8 &&
    multiMeshSnap.snapshot.debug.visibleCount > 0,
    'Raycast-Sichtbarkeitsprüfung hat nicht mindestens acht Kandidaten geprüft oder keinen sichtbaren Kandidaten bestätigt: ' + JSON.stringify({ batch: multiMeshSnap.visibilityBatch, debug: multiMeshSnap.snapshot.debug }));
  const snapTimings = multiMeshSnap.snapshot.debug;
  for (const key of ['collectionDurationMs', 'projectionDurationMs', 'visibilityDurationMs']) {
    assert.ok(Number.isFinite(snapTimings[key]) && snapTimings[key] >= 0 && snapTimings[key] < 5000,
      'Mehrfach-Mesh-Fangpipeline hat eine ungültige oder zu hohe Laufzeit für ' + key + ': ' + JSON.stringify(snapTimings));
  }
  assert.ok(snapTimings.collectionDurationMs > 0 && snapTimings.projectionDurationMs > 0 &&
    snapTimings.visibilityDurationMs > 0,
    'Nicht alle drei Fangphasen wurden tatsächlich zeitlich erfasst: ' + JSON.stringify(snapTimings));
  console.log('SILMO-FANGPIPELINE-LAUFZEIT', JSON.stringify({
    meshCount: snapTimings.meshCount,
    candidateCount: multiMeshSnap.snapshot.candidateCount,
    projectedCount: snapTimings.projectedCount,
    visibilityChecks: snapTimings.visibilityChecks,
    visibleCount: snapTimings.visibleCount,
    visibilityBatchTested: multiMeshSnap.visibilityBatch.testedCount,
    collectionDurationMs: snapTimings.collectionDurationMs,
    projectionDurationMs: snapTimings.projectionDurationMs,
    visibilityDurationMs: snapTimings.visibilityDurationMs
  }));
  await page.evaluate(ids => window.__silmoRemoveMultiMeshSnapFixture?.(ids), multiMeshFixture.ids);

  // Sichtbarkeitstest: Ein vorderer Körper verdeckt genau einen Fangpunkt.
  // Der verdeckte Punkt darf nicht als Fangziel gelten; ein freier Punkt
  // desselben Ziel-Meshes muss weiterhin sichtbar bleiben.
  const occlusionFixture = await page.evaluate(() => window.__silmoCreateOcclusionSnapFixture?.());
  assert.ok(occlusionFixture?.ids?.length === 2,
    'Sichtbarkeitstest-Körper konnten nicht erstellt werden: ' + JSON.stringify(occlusionFixture));
  const occlusionSnapshot = await page.evaluate(fixture =>
    window.__silmoEndpointSnapOcclusionSnapshot?.(fixture), occlusionFixture);
  console.log('SILMO-FANGSICHTBARKEIT-VERDECKUNG', JSON.stringify({
    fixture: occlusionFixture,
    result: occlusionSnapshot
  }));
  assert.equal(occlusionSnapshot?.hidden?.found, true,
    'Der gezielt verdeckte Fangpunkt wurde in der Szene nicht gefunden: ' + JSON.stringify(occlusionSnapshot));
  assert.equal(occlusionSnapshot.hidden.visible, false,
    'Ein durch einen vorderen Mesh-Körper verdeckter Fangpunkt wurde fälschlich als sichtbar bewertet: ' +
      JSON.stringify(occlusionSnapshot));
  assert.equal(occlusionSnapshot?.visible?.found, true,
    'Der freie Vergleichs-Fangpunkt wurde nicht gefunden: ' + JSON.stringify(occlusionSnapshot));
  assert.equal(occlusionSnapshot.visible.visible, true,
    'Ein nicht verdeckter Vergleichs-Fangpunkt wurde fälschlich als unsichtbar bewertet: ' +
      JSON.stringify(occlusionSnapshot));
  await page.evaluate(ids => window.__silmoRemoveOcclusionSnapFixture?.(ids), occlusionFixture.ids);

  // Belastungstest für die Kantenanalyse: ein dicht trianguliertes, flaches
  // Gitter enthält viele Dreiecke, aber nur seinen äusseren Rand als Feature-Kanten.
  const edgeLoad = await page.evaluate(() => {
    const gridSize = 80;
    const positions = [];
    const indices = [];
    for (let y = 0; y <= gridSize; y++) {
      for (let x = 0; x <= gridSize; x++) positions.push(x, y, 0);
    }
    const row = gridSize + 1;
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        const a = y * row + x;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    const started = performance.now();
    const edges = window.SILMOInference.findFeatureEdgeMidpoints(positions, indices);
    return { gridSize, triangleCount: indices.length / 3, vertexCount: positions.length / 3,
      featureEdgeCount: edges.length, durationMs: performance.now() - started };
  });
  assert.equal(edgeLoad.triangleCount, 12800, 'Belastungstest hat nicht die erwartete Dreiecksmenge erzeugt');
  assert.equal(edgeLoad.featureEdgeCount, 320,
    'Kantenanalyse erkennt bei einem grossen flachen Gitter nicht nur den Aussenrand: ' + JSON.stringify(edgeLoad));
  assert.ok(edgeLoad.durationMs < 5000,
    'Kantenanalyse überschreitet das grosszügige 5-Sekunden-Testlimit: ' + JSON.stringify(edgeLoad));
  console.log('SILMO-KANTEN-BELASTUNGSTEST', JSON.stringify(edgeLoad));

  // UI-Integration: numerische Positionsfelder zeigen echte Weltkoordinaten.
  await page.locator('#addCube').click();
  // Die numerischen Objekt-Eigenschaften liegen im Arbeitsbereich „Bearbeiten“.
  // Vor der UI-Prüfung muss dieser Bereich wie bei einer echten Bedienung geöffnet werden.
  await page.locator('.tool-tab[data-tab="edit"]').click();
  const positionLabels = await page.locator('#positionFields label').allTextContents();
  assert.deepEqual(positionLabels, [
    'Weltposition X (mm)', 'Weltposition Y (mm)', 'Unterseite Z (mm)'
  ], 'Positionsfelder sind nicht eindeutig als Weltkoordinaten beschriftet');
  assert.equal(await page.locator('#rotationFields').count(), 0,
    'Alte Drehfelder dürfen nicht mehr in der Seitenleiste vorhanden sein');
  const rotationLabel = page.locator('#rotationAngleLabel');
  assert.equal(await rotationLabel.count(), 1,
    'Das neue Winkel-Eingabefeld im 3D-Arbeitsbereich fehlt');
  await page.locator('#gizmoModeToggle').click();
  await rotationLabel.waitFor({ state: 'visible' });
  const rotationOverlayState = await page.evaluate(() => ({
    visible: !document.querySelector('#rotationAngleLabel')?.hidden,
    insideViewport: (() => {
      const label = document.querySelector('#rotationAngleLabel');
      const viewport = document.querySelector('#viewport');
      const rect = label?.getBoundingClientRect();
      const parent = viewport?.getBoundingClientRect();
      return Boolean(rect && parent && rect.left >= parent.left && rect.right <= parent.right &&
        rect.top >= parent.top && rect.bottom <= parent.bottom);
    })(),
    axis: document.querySelector('#rotationAngleLabel')?.dataset.axis || null
  }));
  assert.equal(rotationOverlayState.visible, true, 'Winkeleingabe wird im Drehmodus nicht eingeblendet');
  await rotationLabel.fill('15°');
  await rotationLabel.blur();
  await page.waitForFunction(() => document.querySelector('#status')?.textContent.includes('15°'));
  assert.equal(await rotationLabel.inputValue(), '15',
    'Winkeleingabe normalisiert Gradangaben mit Einheit nicht korrekt');

  assert.equal(rotationOverlayState.insideViewport, true,
    'Winkeleingabe liegt nicht innerhalb der 3D-Arbeitsfläche: ' + JSON.stringify(rotationOverlayState));
  await rotationLabel.fill('45');
  await rotationLabel.press('Enter');
  const numericRotation = await page.evaluate(() => {
    const transforms = window.__silmoTutorialAllTransforms?.() || [];
    return transforms[transforms.length - 1];
  });
  assert.ok(Math.abs(numericRotation.qz - Math.sin(Math.PI / 8)) < 1e-8 &&
    Math.abs(numericRotation.qw - Math.cos(Math.PI / 8)) < 1e-8,
    'Numerische Drehung über das Winkel-Eingabefeld wurde nicht korrekt angewendet: ' + JSON.stringify(numericRotation));
  const xField = page.locator('#positionFields .field').nth(0).locator('input');
  await xField.fill('35.25');
  await xField.blur(); // makeInput übernimmt Zahlen beim Verlassen des Feldes.
  const worldPositionInput = await page.evaluate(() => ({
    position: window.__silmoTutorialPositionSnapshot?.(),
    expected: window.SILMOUnits.mmToWorldUnits(35.25)
  }));
  assert.ok(Math.abs(worldPositionInput.position.x - worldPositionInput.expected) < 1e-8,
    'Numerische X-Eingabe wurde nicht als Weltkoordinate angewendet: ' + JSON.stringify(worldPositionInput));
  // Zurück zum Erstellungsbereich wechseln: Der Würfel-Button ist dort
  // sichtbar. Danach wieder den Eigenschaftenbereich für Gruppenwerte öffnen.
  await page.locator('.tool-tab[data-tab="create"]').click();
  // Die Modellieren-Seite trennt Grundformen und Objektliste in zwei Unterreiter.
  // Zuerst die maximierte 3D-Ansicht verlassen, weil sie das linke Panel ausblendet.
  if (await page.locator('body').evaluate(el => el.classList.contains('viewport-expanded'))) {
    await page.locator('#expandToggle').click();
  }
  const createSubtab = page.locator('#pane-create-left .inner-tab-nav button');
  await createSubtab.filter({ hasText: 'Grundformen' }).click();
  // Die Objektliste bleibt im DOM, ist aber in ihrem Unterreiter ausgeblendet.
  // Deshalb wird die Ausgangszahl unabhängig von der Sichtbarkeit ermittelt.
  const objectCountBeforeGroupTest = await page.locator('#objects .object-select').count();
  await page.locator('#addCube').click();
  await createSubtab.filter({ hasText: 'Objektliste' }).click();
  const objectListDiagnostic = await page.evaluate(() => {
    const list = document.querySelector('#objects');
    const panel = document.querySelector('.left-panel');
    const describe = element => {
      if (!element) return null;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return { id: element.id, className: element.className, hidden: element.hidden,
        display: style.display, visibility: style.visibility, opacity: style.opacity,
        width: rect.width, height: rect.height, childCount: element.children.length };
    };
    return { bodyClass: document.body.className, list: describe(list),
      panel: describe(panel), rows: [...document.querySelectorAll('#objects .object-select')].map(describe),
      activeTabs: [...document.querySelectorAll('.tool-tab[aria-selected="true"]')].map(tab => tab.dataset.tab),
      objectSnapshotCount: window.__silmoTutorialAllTransforms?.().length ?? null };
  });
  console.log('SILMO-GROUP-OBJECT-LIST-DIAGNOSTIC', JSON.stringify({
    objectCountBeforeGroupTest, objectListDiagnostic
  }));
  const objectRows = page.locator('#objects .object-select');
  assert.equal(await objectRows.count(), objectCountBeforeGroupTest + 1,
    'Der zweite Testkörper wurde nicht genau einmal angelegt');
  const objectRowsLayout = await objectRows.evaluateAll(rows => rows.map(row => {
    const rect = row.getBoundingClientRect();
    const style = getComputedStyle(row);
    return { width: rect.width, height: rect.height, display: style.display, visibility: style.visibility };
  }));
  assert.ok(objectRowsLayout.every(row => row.width > 0 && row.height > 0 &&
    row.display !== 'none' && row.visibility !== 'hidden'),
    'Objektliste enthält Zeilen ohne sichtbare Bedienfläche: ' + JSON.stringify(objectRowsLayout));
  const newestObject = objectRows.last();
  const previousObject = objectRows.nth(objectCountBeforeGroupTest - 1);
  assert.ok(objectCountBeforeGroupTest >= 1, 'Für den Mehrfachauswahltest fehlt der erste Testkörper');
  await newestObject.click();
  await previousObject.click({ modifiers: ['Control'] });
  await page.locator('.tool-tab[data-tab="edit"]').click();
  const groupLabels = await page.locator('#groupPositionFields label').allTextContents();
  assert.deepEqual(groupLabels, [
    'Auswahlzentrum X (mm)', 'Auswahlzentrum Y (mm)', 'Auswahlzentrum Z (mm)'
  ], 'Numerische Gruppenposition wird bei Mehrfachauswahl nicht angezeigt');
  const groupTestIds = [
    await newestObject.getAttribute('data-object-id'),
    await previousObject.getAttribute('data-object-id')
  ];
  assert.ok(groupTestIds.every(Boolean) && new Set(groupTestIds).size === 2,
    'Die zwei ausgewählten Testkörper besitzen keine eindeutigen Objekt-IDs');
  const beforeGroupMove = await page.evaluate(ids =>
    window.__silmoTutorialAllWorldPositions?.().filter(position => ids.includes(position.uuid)), groupTestIds);
  const groupX = page.locator('#groupPositionFields .field').nth(0).locator('input');
  await groupX.fill('80');
  await groupX.blur();
  const afterGroupMove = await page.evaluate(ids =>
    window.__silmoTutorialAllWorldPositions?.().filter(position => ids.includes(position.uuid)), groupTestIds);
  assert.equal(afterGroupMove.length, 2, 'Weltpositions-Snapshot enthält nicht genau die zwei ausgewählten Testkörper');
  const beforeDelta = beforeGroupMove.map((p, i) => afterGroupMove[i].x - p.x);
  assert.ok(beforeDelta.every(delta => Math.abs(delta - beforeDelta[0]) < 1e-8),
    'Mehrfachauswahl wurde nicht als starre Gruppe verschoben: ' + JSON.stringify({ beforeGroupMove, afterGroupMove }));
  const beforeSpacing = Math.hypot(beforeGroupMove[0].x - beforeGroupMove[1].x,
    beforeGroupMove[0].y - beforeGroupMove[1].y, beforeGroupMove[0].z - beforeGroupMove[1].z);
  const afterSpacing = Math.hypot(afterGroupMove[0].x - afterGroupMove[1].x,
    afterGroupMove[0].y - afterGroupMove[1].y, afterGroupMove[0].z - afterGroupMove[1].z);
  assert.ok(Math.abs(beforeSpacing - afterSpacing) < 1e-8,
    'Abstand zwischen ausgewählten Körpern wurde bei Gruppenverschiebung verändert');

  // Gemeinsame Rotation und Skalierung im Eigenschaftenfenster.
  const beforeGroupRotation = await page.evaluate(ids =>
    window.__silmoTutorialAllWorldPositions?.().filter(position => ids.includes(position.uuid)), groupTestIds);
  const groupRotationZ = page.locator('#groupRotationFields .field').nth(2).locator('input');
  await groupRotationZ.fill('90°');
  await groupRotationZ.blur();
  const afterGroupRotation = await page.evaluate(ids =>
    window.__silmoTutorialAllWorldPositions?.().filter(position => ids.includes(position.uuid)), groupTestIds);
  const centerOf = positions => positions.reduce((sum, p) => ({
    x: sum.x + p.x / positions.length,
    y: sum.y + p.y / positions.length,
    z: sum.z + p.z / positions.length
  }), { x: 0, y: 0, z: 0 });
  const rotationCenterBefore = centerOf(beforeGroupRotation);
  const rotationCenterAfter = centerOf(afterGroupRotation);
  assert.ok(Math.hypot(rotationCenterBefore.x - rotationCenterAfter.x,
    rotationCenterBefore.y - rotationCenterAfter.y, rotationCenterBefore.z - rotationCenterAfter.z) < 1e-7,
    'Gruppendrehung hat das gemeinsame Auswahlzentrum verschoben');
  const groupScale = page.locator('#groupScaleFields input');
  await groupScale.fill('150 %');
  await groupScale.blur();
  const afterGroupScale = await page.evaluate(ids =>
    window.__silmoTutorialAllWorldPositions?.().filter(position => ids.includes(position.uuid)), groupTestIds);
  const distanceBeforeScale = Math.hypot(afterGroupRotation[0].x - rotationCenterAfter.x,
    afterGroupRotation[0].y - rotationCenterAfter.y, afterGroupRotation[0].z - rotationCenterAfter.z);
  const distanceAfterScale = Math.hypot(afterGroupScale[0].x - rotationCenterAfter.x,
    afterGroupScale[0].y - rotationCenterAfter.y, afterGroupScale[0].z - rotationCenterAfter.z);
  assert.ok(Math.abs(distanceAfterScale - distanceBeforeScale * 1.5) < 1e-7,
    'Gruppenskalierung hat den Abstand zum Auswahlzentrum nicht proportional verändert');

  const numericRuntime = await page.evaluate(() => {
    const parser = window.SILMONumericInput;
    if (!parser) return { available: false };
    let wrongUnitRejected = false;
    try { parser.parse('2 cm', { unit: 'deg' }); } catch { wrongUnitRejected = true; }
    return {
      available: true,
      centimetres: parser.parse('2,5 cm', { unit: 'mm' }),
      inches: parser.parse('1 in', { unit: 'mm' }),
      angle: parser.parse('90°', { unit: 'deg' }),
      percent: parser.parse('150 %', { unit: '%' }),
      wrongUnitRejected
    };
  });
  assert.deepEqual(numericRuntime, {
    available: true, centimetres: 25, inches: 25.4, angle: 90, percent: 150, wrongUnitRejected: true
  }, 'Einheitenparser ist in der Browser-App nicht korrekt verfügbar');
  const groupPositionX = page.locator('#groupPositionFields input').first();
  await groupPositionX.fill('2,5 cm');
  await groupPositionX.blur();
  await page.waitForFunction(() => document.querySelector('#groupPositionFields input')?.value === '25.00');
  assert.equal(await page.locator('#groupPositionFields input').first().inputValue(), '25.00',
    'Gruppenposition übernimmt Zentimeter-Eingaben nicht als Millimeter');

  const measurementRuntime = await page.evaluate(() => {
    const api = window.SILMOMeasurement;
    if (!api || !document.querySelector('#startMeasurement') || !document.querySelector('#measurementUnit')) return { available: false };
    const distanceMM = window.__silmoMeasurementTestAdd([0, 0, 0], [0.3, 0.4, 0]);
    document.querySelector('#measurementUnit').value = 'cm';
    document.querySelector('#measurementUnit').dispatchEvent(new Event('change', { bubbles: true }));
    const beforeRestore = window.__silmoMeasurementSnapshot();
    window.__silmoMeasurementRestore([{ start: [0, 0, 0], end: [0.3, 0.4, 0], distanceMM: 5 }]);
    const restored = window.__silmoMeasurementSnapshot();
    return { available: true, distanceMM, beforeRestore, restored,
      label: document.querySelector('#measurementList')?.textContent || '',
      visualLabels: document.querySelectorAll('.silmo-measurement-label').length };
  });
  assert.equal(measurementRuntime.available, true, 'Messwerkzeug ist in der Messansicht nicht verfügbar');
  assert.equal(measurementRuntime.distanceMM, 5, '3D-Messwerkzeug rechnet Weltkoordinaten nicht in Millimeter um');
  assert.equal(measurementRuntime.beforeRestore.count, 1, 'Messung wird nicht in der Messliste geführt');
  assert.equal(measurementRuntime.restored.count, 1, 'Gespeicherte Messung wird nicht wiederhergestellt');
  assert.equal(measurementRuntime.restored.unit, 'cm', 'Anzeigeeinheit wird nicht übernommen');
  assert.equal(measurementRuntime.visualLabels, 1, 'Wiederhergestellte Messung hat keine sichtbare Beschriftung');
  assert.match(measurementRuntime.label, /0.5 cm/, 'Messwert wird nicht in der gewählten Einheit angezeigt');
  const advancedMeasurements = await page.evaluate(() => {
    const api = window.SILMOMeasurement;
    const angle = api.createAngleMeasurement([1,0,0],[0,0,0],[0,1,0]);
    const circle = api.createCircleMeasurement([1,0,0],[0,1,0],[-1,0,0]);
    window.__silmoMeasurementRestore([
      { kind: 'angle', points: angle.points, angleDeg: angle.angleDeg },
      { kind: 'circle', points: circle.points, radiusMM: circle.radiusMM, diameterMM: circle.diameterMM }
    ]);
    return window.__silmoMeasurementSnapshot();
  });
  assert.deepEqual(advancedMeasurements.kinds, ['angle', 'circle'], 'Winkel- und Kreismessungen werden nicht wiederhergestellt');
  assert.equal(advancedMeasurements.count, 2, 'Erweiterte Messungen fehlen in der Messliste');


  // Die Komponentenaktionen liegen im Modellieren-Bereich. Frühere Prüfschritte wechseln
  // in den Messbereich; vor dem UI-Test daher bewusst zurückschalten.
  await page.locator('.tool-tab[data-tab="create"]').click();
  // Die Modellieren-Seite besitzt eigene Unterreiter. Die Komponentenaktionen
  // sitzen bei den Grundformen und werden erst nach deren Auswahl sichtbar.
  const basicsTab = page.getByRole('tab', { name: 'Grundformen', exact: true });
  if (await basicsTab.count()) await basicsTab.click();
  // UI-Integration: Komponentendefinition, neue Instanz und History bleiben gekoppelt.
  await page.locator('#silmoCreateComponent').waitFor({ state: 'visible' });
  const componentSourceRow = page.locator('#objects .object-select').last();
  await componentSourceRow.waitFor({ state: 'attached' });
  // Die Objektliste kann im responsiven Beginner-Layout in einem eingeklappten
  // Panel liegen. Die Komponentenaktion wird deshalb über denselben DOM-Click-
  // Handler ausgelöst; die vorherigen Tests prüfen die sichtbare Auswahl per UI.
  await componentSourceRow.evaluate(element => element.click());
  await page.locator('#silmoCreateComponent').click();
  let componentState = await page.evaluate(() => window.__silmoComponentSnapshot?.() || []);
  assert.equal(componentState.length, 1, 'Komponentenerstellung hat keine Definition angelegt');
  assert.equal(componentState[0].instanceCount, 1, 'Ausgangskomponente hat nicht genau eine Instanz');
  await page.locator('#silmoCreateComponentInstance').click();
  componentState = await page.evaluate(() => window.__silmoComponentSnapshot?.() || []);
  assert.equal(componentState[0].instanceCount, 2, 'Neue Komponenteninstanz wurde nicht eingesetzt');
  assert.ok(componentState[0].instances.every(instance => instance.sharedGeometry),
    'Komponenteninstanzen teilen ihre Geometrie nicht');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => window.__silmoComponentSnapshot?.()[0]?.instanceCount === 1);
  await page.keyboard.press('Control+y');
  await page.waitForFunction(() => window.__silmoComponentSnapshot?.()[0]?.instanceCount === 2);
  await page.locator('#silmoMakeComponentUnique').click();
  await page.waitForFunction(() => window.__silmoComponentSnapshot?.().length === 2);
  const uniqueComponents = await page.evaluate(() => window.__silmoComponentSnapshot?.() || []);
  assert.ok(uniqueComponents.every(component => component.instanceCount === 1),
    'Eigenständige Komponente wurde nicht von der ursprünglichen Definition getrennt');
  const uniqueGeometryIds = uniqueComponents.map(component => component.instances[0].geometryIds[0]);
  assert.equal(new Set(uniqueGeometryIds).size, 2,
    'Eigenständige Instanz teilt ihre Geometrie weiterhin mit der Quellkomponente');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => {
    const state = window.__silmoComponentSnapshot?.() || [];
    return state.length === 1 && state[0].instanceCount === 2;
  });
  await page.keyboard.press('Control+y');
  await page.waitForFunction(() => window.__silmoComponentSnapshot?.().length === 2);

  // Direkte Dreiecks-Flächenauswahl auf normalen Meshes und STL-artigen Puffern.
  const meshFacePage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const meshFaceErrors = [];
  meshFacePage.on('pageerror', error => meshFaceErrors.push(error.stack || error.message));
  meshFacePage.on('console', message => { if (message.type() === 'error') meshFaceErrors.push(message.text()); });
  await meshFacePage.route('https://**/*', route => route.abort());
  await meshFacePage.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await meshFacePage.waitForSelector('#viewport canvas', { timeout: 20000 });
  // Mesh-Bearbeitung liegt bewusst im Expertenbereich; der Test schaltet
  // denselben UI-Modus frei, den ein Nutzer dafür aktivieren muss.
  await meshFacePage.evaluate(() => {
    document.body.classList.remove('beginner-mode');
    document.body.classList.add('expert-mode');
  });

  // Direkte Eckpunktauswahl auf indizierten und STL-artigen nicht-indizierten Meshes.
  for (const nonIndexed of [false, true]) {
    const meshObjectId = await meshFacePage.evaluate(value =>
      window.__silmoAddMeshFaceSelectionTestObject(value), nonIndexed);
    assert.ok(meshObjectId, 'Test-Mesh für Eckpunktauswahl konnte nicht angelegt werden');
    assert.equal(await meshFacePage.evaluate(() =>
      document.getElementById('toggleMeshVertexPick')?.disabled), false,
      'Mesh-Eckpunktauswahl bleibt für ein gewöhnliches Mesh deaktiviert');
    await meshFacePage.evaluate(() => document.getElementById('toggleMeshVertexPick').click());
    const vertexPoint = await meshFacePage.evaluate(() => window.__silmoMeshVertexTestPoint());
    assert.ok(vertexPoint, 'Es wurde kein tatsächlich sichtbarer Mesh-Eckpunkt gefunden');
    const geometryBefore = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    await meshFacePage.evaluate(snapshot => {
      window.__silmoExpectedMeshGeometryBeforeMove = JSON.stringify(snapshot.positions);
    }, geometryBefore);
    await meshFacePage.mouse.move(vertexPoint.x, vertexPoint.y);
    await meshFacePage.waitForFunction(({ meshId, vertexKey }) =>
      window.__silmoMeshVertexSelectionSnapshot()?.hoveredVertexKey === meshId + ':' + vertexKey,
      { meshId: vertexPoint.meshId, vertexKey: vertexPoint.vertexKey }, { timeout: 5000 });
    const hoverSnapshot = await meshFacePage.evaluate(() => window.__silmoMeshVertexSelectionSnapshot());
    assert.equal(hoverSnapshot.hasHoverOverlay, true, 'Mesh-Eckpunkt-Hover zeigt keine cyanfarbene Vorschau');
    await meshFacePage.mouse.click(vertexPoint.x, vertexPoint.y);
    await meshFacePage.waitForFunction(vertexKey =>
      window.__silmoMeshVertexSelectionSnapshot()?.selected?.vertexKey === vertexKey,
      vertexPoint.vertexKey, { timeout: 5000 });
    const selectedVertexSnapshot = await meshFacePage.evaluate(() => window.__silmoMeshVertexSelectionSnapshot());
    assert.equal(selectedVertexSnapshot.hasSelectedOverlay, true, 'Ausgewählter Mesh-Eckpunkt wird nicht orange markiert');
    assert.equal(selectedVertexSnapshot.hasHoverOverlay, false, 'Eckpunkt-Hover bleibt nach dauerhafter Auswahl liegen');
    assert.equal(selectedVertexSnapshot.selected.objectId, meshObjectId, 'Mesh-Eckpunkt ist dem falschen SILMO-Objekt zugeordnet');
    assert.ok(Number.isInteger(selectedVertexSnapshot.selected.vertexIndex), 'Ausgewählter Mesh-Eckpunkt besitzt keinen Quellindex');
    assert.equal(selectedVertexSnapshot.selected.coordinateMM.length, 3, 'Eckpunktkoordinaten sind unvollständig');
    assert.ok(selectedVertexSnapshot.selected.coordinateMM.every(Number.isFinite), 'Eckpunktkoordinaten sind nicht endlich');
    const geometryAfter = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    assert.deepEqual(geometryAfter, geometryBefore, 'Reine Eckpunktauswahl hat die Quellgeometrie verändert');
    await meshFacePage.evaluate(() =>
      document.getElementById('meshFaceSelectionPanel')?.classList.remove('expert-only'));
    assert.equal(await meshFacePage.locator('#applyMeshVertexMove').isDisabled(), false,
      'Eckpunkt-Bearbeitung wird nach einer gültigen Auswahl nicht freigeschaltet');
    await meshFacePage.locator('#meshVertexMoveAxis').selectOption('z');
    await meshFacePage.locator('#meshVertexMoveDistance').fill('1.5');
    await meshFacePage.locator('#applyMeshVertexMove').click();
    await meshFacePage.waitForFunction(() =>
      document.getElementById('meshVertexSelectionSummary')?.textContent.includes('Eckpunkt verschoben'));
    const geometryMoved = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    assert.notDeepEqual(geometryMoved, geometryBefore,
      'Numerische Mesh-Eckpunktbearbeitung hat die Quellgeometrie nicht verändert');
    await meshFacePage.keyboard.press('Control+z');
    await meshFacePage.waitForFunction(() => {
      const current = window.__silmoMeshFaceGeometrySnapshot();
      return JSON.stringify(current?.positions) === window.__silmoExpectedMeshGeometryBeforeMove;
    });
    await meshFacePage.keyboard.press('Escape');
    await meshFacePage.waitForFunction(() => window.__silmoMeshVertexSelectionSnapshot()?.active === false);
    const afterEscape = await meshFacePage.evaluate(() => window.__silmoMeshVertexSelectionSnapshot());
    assert.equal(afterEscape.hasSelectedOverlay, true, 'Escape entfernt den gewählten Eckpunkt statt nur den Auswahlmodus zu beenden');
  }

  for (const nonIndexed of [false, true]) {
    const meshObjectId = await meshFacePage.evaluate(value =>
      window.__silmoAddMeshFaceSelectionTestObject(value), nonIndexed);
    assert.ok(meshObjectId, 'Test-Mesh konnte nicht angelegt werden');
    assert.equal(await meshFacePage.evaluate(() =>
      document.getElementById('toggleMeshFacePick')?.disabled), false,
      'Mesh-Flächenauswahl bleibt für ein gewöhnliches Mesh deaktiviert');
    await meshFacePage.evaluate(() => document.getElementById('toggleMeshFacePick').click());
    const meshFacePoint = await meshFacePage.evaluate(() => window.__silmoMeshFaceTestPoint());
    assert.ok(meshFacePoint && meshFacePoint.canvasHit,
      'Es wurde keine tatsächlich sichtbare Dreiecksfläche im Viewport gefunden: ' + JSON.stringify(meshFacePoint));
    const geometryBefore = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    await meshFacePage.mouse.move(meshFacePoint.x, meshFacePoint.y);
    await meshFacePage.waitForFunction(faceIndex =>
      window.__silmoMeshFaceSelectionSnapshot()?.hoveredFaceIndex === faceIndex,
      meshFacePoint.faceIndex, { timeout: 5000 });
    const hoverSnapshot = await meshFacePage.evaluate(() => window.__silmoMeshFaceSelectionSnapshot());
    assert.equal(hoverSnapshot.hasHoverOverlay, true, 'Mesh-Flächen-Hover zeigt keine cyanfarbene Vorschau');
    await meshFacePage.mouse.click(meshFacePoint.x, meshFacePoint.y);
    await meshFacePage.waitForFunction(faceIndex =>
      window.__silmoMeshFaceSelectionSnapshot()?.selected?.faceIndex === faceIndex,
      meshFacePoint.faceIndex, { timeout: 5000 });
    const selectedFaceSnapshot = await meshFacePage.evaluate(() => window.__silmoMeshFaceSelectionSnapshot());
    assert.equal(selectedFaceSnapshot.hasSelectedOverlay, true, 'Ausgewählte Mesh-Fläche wird nicht orange hervorgehoben');
    assert.equal(selectedFaceSnapshot.hasHoverOverlay, false, 'Hover-Vorschau bleibt nach der dauerhaften Auswahl liegen');
    assert.equal(selectedFaceSnapshot.selected.objectId, meshObjectId, 'Mesh-Fläche ist dem falschen SILMO-Objekt zugeordnet');
    assert.ok(selectedFaceSnapshot.selected.areaMM2 > 0, 'Mesh-Fläche besitzt keine berechnete reale Fläche');
    const geometryAfter = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    assert.deepEqual(geometryAfter, geometryBefore, 'Reine Flächenauswahl hat die Quellgeometrie verändert');
    await meshFacePage.keyboard.press('Escape');
    await meshFacePage.waitForFunction(() => window.__silmoMeshFaceSelectionSnapshot()?.active === false);
    const afterEscape = await meshFacePage.evaluate(() => window.__silmoMeshFaceSelectionSnapshot());
    assert.equal(afterEscape.hasSelectedOverlay, true, 'Escape entfernt die gewählte Fläche statt nur den Auswahlmodus zu beenden');
  }
  // Direkte Feature-Kantenauswahl: echte scharfe Kanten, keine Dreiecksdiagonalen.
  for (const nonIndexed of [false, true]) {
    const meshObjectId = await meshFacePage.evaluate(value =>
      window.__silmoAddMeshFaceSelectionTestObject(value), nonIndexed);
    assert.ok(meshObjectId, 'Test-Mesh für Kantenauswahl konnte nicht angelegt werden');
    assert.equal(await meshFacePage.evaluate(() =>
      document.getElementById('toggleMeshEdgePick')?.disabled), false,
      'Mesh-Kantenauswahl bleibt für ein gewöhnliches Mesh deaktiviert');
    await meshFacePage.evaluate(() => document.getElementById('toggleMeshEdgePick').click());
    const edgeVisibility = await meshFacePage.evaluate(() => window.__silmoMeshEdgeVisibilityTest());
    assert.ok(edgeVisibility && edgeVisibility.hiddenEdgeKey !== edgeVisibility.selectedEdgeKey,
      'Eine verdeckte Mesh-Kante konnte durch den Körper hindurch ausgewählt werden: ' + JSON.stringify(edgeVisibility));
    const edgePoint = await meshFacePage.evaluate(() => window.__silmoMeshEdgeTestPoint());
    assert.ok(edgePoint, 'Es wurde keine tatsächlich sichtbare Feature-Kante im Viewport gefunden');
    const geometryBefore = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    await meshFacePage.mouse.move(edgePoint.x, edgePoint.y);
    await meshFacePage.waitForFunction(({ meshId, edgeKey }) =>
      window.__silmoMeshEdgeSelectionSnapshot()?.hoveredEdgeKey === meshId + ':' + edgeKey,
      { meshId: edgePoint.meshId, edgeKey: edgePoint.edgeKey }, { timeout: 5000 });
    const hoverSnapshot = await meshFacePage.evaluate(() => window.__silmoMeshEdgeSelectionSnapshot());
    assert.equal(hoverSnapshot.hasHoverOverlay, true, 'Mesh-Kanten-Hover zeigt keine cyanfarbene Vorschau');
    await meshFacePage.mouse.click(edgePoint.x, edgePoint.y);
    await meshFacePage.waitForFunction(edgeKey =>
      window.__silmoMeshEdgeSelectionSnapshot()?.selected?.edgeKey === edgeKey,
      edgePoint.edgeKey, { timeout: 5000 });
    const selectedEdgeSnapshot = await meshFacePage.evaluate(() => window.__silmoMeshEdgeSelectionSnapshot());
    assert.equal(selectedEdgeSnapshot.hasSelectedOverlay, true, 'Ausgewählte Mesh-Kante wird nicht orange hervorgehoben');
    assert.equal(selectedEdgeSnapshot.hasHoverOverlay, false, 'Kanten-Hover bleibt nach dauerhafter Auswahl liegen');
    assert.equal(selectedEdgeSnapshot.selected.objectId, meshObjectId, 'Mesh-Kante ist dem falschen SILMO-Objekt zugeordnet');
    assert.ok(selectedEdgeSnapshot.selected.lengthMM > 0, 'Mesh-Kante besitzt keine berechnete Länge');
    assert.equal(selectedEdgeSnapshot.selected.boundary, false, 'Würfelkante wurde fälschlich als offene Randkante klassifiziert');
    const geometryAfter = await meshFacePage.evaluate(() => window.__silmoMeshFaceGeometrySnapshot());
    assert.deepEqual(geometryAfter, geometryBefore, 'Reine Kantenauswahl hat die Quellgeometrie verändert');
    await meshFacePage.keyboard.press('Escape');
    await meshFacePage.waitForFunction(() => window.__silmoMeshEdgeSelectionSnapshot()?.active === false);
    const afterEscape = await meshFacePage.evaluate(() => window.__silmoMeshEdgeSelectionSnapshot());
    assert.equal(afterEscape.hasSelectedOverlay, true, 'Escape entfernt die gewählte Kante statt nur den Auswahlmodus zu beenden');
  }
  assert.deepEqual(meshFaceErrors, [], 'Mesh-Flächen- oder Kantenauswahl erzeugt Browserfehler');
  await meshFacePage.close();

  assert.deepEqual(errors, [], 'Browser-Konsole enthält Fehler während der Modellierprüfung');
  await page.screenshot({ path: 'test-results/sketchup-modeling-focused.png', fullPage: true });
  console.log('MODELLIER-KURZTEST BESTANDEN: Tastenkürzel, Hover-Kontur und Objektziehen.');
  console.log(JSON.stringify({ hoverObjectId: hoverState.objectId, draggedObjectId: before.selectedId, movementWorldUnits: movement }));
} catch (error) {
  try { await page.screenshot({ path: 'test-results/sketchup-modeling-focused-failed.png', fullPage: true }); } catch {}
  console.error('MODELLIER-KURZTEST FEHLGESCHLAGEN:', error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
