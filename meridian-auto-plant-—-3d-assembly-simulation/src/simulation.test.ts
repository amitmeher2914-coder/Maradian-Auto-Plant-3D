import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const htmlPath = path.resolve(process.cwd(), 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const startMarker = '/* PLANT_LOGIC_START */';
const endMarker = '/* PLANT_LOGIC_END */';
const sIdx = html.indexOf(startMarker);
const eIdx = html.indexOf(endMarker);
if (sIdx === -1 || eIdx === -1) {
  throw new Error('Could not locate PLANT_LOGIC block in index.html');
}
const logicSource = html.slice(sIdx + startMarker.length, eIdx);

const exportsObj: Record<string, any> = {};
const wrapped = `
  ${logicSource}
  exports.CYCLE_WORK_SEC = CYCLE_WORK_SEC;
  exports.CYCLE_SHIFT_SEC = CYCLE_SHIFT_SEC;
  exports.CYCLE_TOTAL_SEC = CYCLE_TOTAL_SEC;
  exports.ZONE_CENTERS = ZONE_CENTERS;
  exports.MODEL_SPECS = MODEL_SPECS;
  exports.STATIONS = STATIONS;
  exports.evalCarProfile = evalCarProfile;
  exports.evalCarSurfacePoint = evalCarSurfacePoint;
  exports.computeSimulationSnapshot = computeSimulationSnapshot;
  exports.getStationSubTask = getStationSubTask;
  exports.computeWallCutaway = computeWallCutaway;
  exports.clampCameraPosition = clampCameraPosition;
  exports.getCameraPreset = getCameraPreset;
  exports.getCinematicEntryPose = getCinematicEntryPose;
  exports.parseProductionRequirement = parseProductionRequirement;
  exports.computeTrackedVehicleTelemetry = computeTrackedVehicleTelemetry;
  exports.INTRO_DOOR_CENTER_X = INTRO_DOOR_CENTER_X;
  exports.INTRO_DOOR_HALF_WIDTH = INTRO_DOOR_HALF_WIDTH;
  exports.INTRO_DOOR_HEIGHT = INTRO_DOOR_HEIGHT;
  exports.INTRO_FLY_DURATION_SEC = INTRO_FLY_DURATION_SEC;
  exports.getIntroExteriorPose = getIntroExteriorPose;
  exports.getIntroFlythroughPose = getIntroFlythroughPose;
  exports.parseIntroRequirement = parseIntroRequirement;
  exports.filterCarVarieties = filterCarVarieties;
  exports.parseCommand = parseCommand;
`;
vm.runInNewContext(wrapped, { exports: exportsObj, Math });

const {
  CYCLE_WORK_SEC,
  CYCLE_SHIFT_SEC,
  CYCLE_TOTAL_SEC,
  ZONE_CENTERS,
  MODEL_SPECS,
  STATIONS,
  evalCarProfile,
  evalCarSurfacePoint,
  computeSimulationSnapshot,
  getStationSubTask,
  computeWallCutaway,
  clampCameraPosition,
  getCameraPreset,
  getCinematicEntryPose,
  parseProductionRequirement,
  computeTrackedVehicleTelemetry,
  INTRO_DOOR_CENTER_X,
  INTRO_DOOR_HALF_WIDTH,
  INTRO_DOOR_HEIGHT,
  INTRO_FLY_DURATION_SEC,
  getIntroExteriorPose,
  getIntroFlythroughPose,
  parseIntroRequirement,
  filterCarVarieties,
  parseCommand
} = exportsObj;

test('simulation cycle timing is 14s work + 3s AGV transfer', () => {
  assert.equal(CYCLE_WORK_SEC, 14);
  assert.equal(CYCLE_SHIFT_SEC, 3);
  assert.equal(CYCLE_TOTAL_SEC, 17);
  assert.equal(STATIONS.length, 6);
  assert.deepEqual([...ZONE_CENTERS], [-50, -30, -10, 10, 30, 50]);
});

test('6 cars are in flight with continuous build progress and output counter increments on cycle roll', () => {
  const workSnap = computeSimulationSnapshot(7);
  assert.equal(workSnap.isTransfer, false);
  assert.equal(workSnap.completedCount, 0);
  assert.equal(workSnap.slots.length, 6);
  assert.equal(workSnap.enteringSlot, null);
  assert.equal(workSnap.slots[0].x, -50);
  assert.equal(workSnap.slots[5].x, 50);
  assert.ok(Math.abs(workSnap.slots[2].progress - 2.5) < 1e-6);

  const shiftSnap = computeSimulationSnapshot(15.5);
  assert.equal(shiftSnap.isTransfer, true);
  assert.ok(shiftSnap.enteringSlot !== null);
  assert.ok(shiftSnap.slots[0].x > -50 && shiftSnap.slots[0].x < -30);
  assert.ok(shiftSnap.slots[5].x > 50 && shiftSnap.slots[5].x < 70);

  const cycle2Snap = computeSimulationSnapshot(34.5);
  assert.equal(cycle2Snap.completedCount, 2);
});

test('all six car varieties match proportions, wheelbases, and distinct silhouettes', () => {
  assert.equal(MODEL_SPECS.sedan.length, 4.75);
  assert.equal(MODEL_SPECS.sedan.width, 1.85);
  assert.equal(MODEL_SPECS.sedan.height, 1.45);
  assert.equal(MODEL_SPECS.sedan.wheelbase, 2.85);

  assert.equal(MODEL_SPECS.suv.length, 4.70);
  assert.equal(MODEL_SPECS.suv.width, 1.95);
  assert.equal(MODEL_SPECS.suv.height, 1.70);
  assert.equal(MODEL_SPECS.suv.wheelbase, 2.78);
  assert.equal(MODEL_SPECS.suv.hasRoofRails, true);

  assert.equal(MODEL_SPECS.hatchback.length, 4.05);
  assert.equal(MODEL_SPECS.hatchback.width, 1.78);
  assert.equal(MODEL_SPECS.hatchback.height, 1.46);
  assert.equal(MODEL_SPECS.hatchback.wheelbase, 2.55);

  assert.equal(MODEL_SPECS.ev.length, 4.60);
  assert.equal(MODEL_SPECS.ev.width, 1.90);
  assert.equal(MODEL_SPECS.ev.height, 1.60);
  assert.equal(MODEL_SPECS.ev.wheelbase, 2.80);
  assert.equal(MODEL_SPECS.ev.isEv, true);

  assert.equal(MODEL_SPECS.coupe.length, 4.55);
  assert.equal(MODEL_SPECS.coupe.width, 1.88);
  assert.equal(MODEL_SPECS.coupe.height, 1.32);
  assert.equal(MODEL_SPECS.coupe.isTwoDoor, true);

  assert.equal(MODEL_SPECS.truck.length, 5.35);
  assert.equal(MODEL_SPECS.truck.width, 2.02);
  assert.equal(MODEL_SPECS.truck.height, 1.82);
  assert.equal(MODEL_SPECS.truck.isTruck, true);

  const keys = ['sedan', 'suv', 'hatchback', 'ev', 'coupe', 'truck'];
  const colors = new Set(keys.map((k) => MODEL_SPECS[k].paintHex));
  const wheels = new Set(keys.map((k) => MODEL_SPECS[k].wheelRadius));
  const spokes = new Set(keys.map((k) => MODEL_SPECS[k].spokeCount));
  assert.equal(colors.size, 6);
  assert.equal(wheels.size, 6);
  assert.equal(spokes.size, 6);
});

test('parametric car lofting produces symmetric, continuous cross-sections with tumblehome', () => {
  for (const key of ['sedan', 'suv', 'hatchback', 'ev', 'coupe', 'truck']) {
    const spec = MODEL_SPECS[key];
    const roofProf = evalCarProfile(spec, 0.42);
    assert.ok(roofProf.cabinWidth < roofProf.width, `${key} cabinWidth should narrow via tumblehome`);
    assert.ok(roofProf.yTop > roofProf.yBelt, `${key} roof height should exceed beltline`);

    const rightPt = evalCarSurfacePoint(spec, 0.5, 0.15, 0);
    const leftPt = evalCarSurfacePoint(spec, 0.5, Math.PI - 0.15, 0);
    assert.ok(Math.abs(rightPt.z + leftPt.z) < 1e-6, `${key} left/right flank must be symmetric`);
    assert.ok(Math.abs(rightPt.y - leftPt.y) < 1e-6, `${key} left/right height must be symmetric`);
    assert.ok(Number.isFinite(rightPt.x) && Number.isFinite(rightPt.y) && Number.isFinite(rightPt.z));
  }
});

test('filterCarVarieties supports generic prompts and narrows matching varieties', () => {
  assert.equal(filterCarVarieties('').length, 6);
  assert.equal(filterCarVarieties('make a ').length, 6);
  assert.deepEqual([...filterCarVarieties('ev')].map((s: any) => s.key), ['ev']);
  assert.deepEqual([...filterCarVarieties('coupe')].map((s: any) => s.key), ['coupe']);
  assert.deepEqual([...filterCarVarieties('pickup truck')].map((s: any) => s.key), ['truck']);
});

test('command parser handles voice/text commands, variety suggestions, and all 6 car varieties', () => {
  assert.equal(parseCommand('zoom to welding')?.value, 'zone2');
  assert.equal(parseCommand('zoom to paint')?.value, 'zone3');
  assert.equal(parseCommand('zoom to press')?.value, 'zone1');
  assert.equal(parseCommand('zoom to trim')?.value, 'zone4');
  assert.equal(parseCommand('zoom to tires')?.value, 'zone5');
  assert.equal(parseCommand('zoom to inspection')?.value, 'zone6');
  assert.equal(parseCommand('overview')?.value, 'overview');
  assert.equal(parseCommand('showcase')?.value, 'showcase');
  assert.equal(parseCommand('follow')?.value, 'follow');
  assert.equal(parseCommand('tour')?.value, 'tour');
  assert.deepEqual({ ...parseCommand('pause') }, { type: 'playState', value: false, label: 'Simulation paused' });
  assert.deepEqual({ ...parseCommand('play') }, { type: 'playState', value: true, label: 'Simulation running' });
  assert.equal(parseCommand('next stage')?.type, 'nextStage');
  assert.equal(parseCommand('faster')?.value, 1);
  assert.equal(parseCommand('slower')?.value, -1);
  assert.equal(parseCommand('show varieties')?.type, 'toggleSuggestions');
  assert.equal(parseCommand('suggest cars')?.type, 'toggleSuggestions');
  assert.equal(parseCommand('show SUV')?.value, 'suv');
  assert.equal(parseCommand('i want to manufacture an suv')?.value, 'suv');
  assert.equal(parseCommand('show sedan')?.value, 'sedan');
  assert.equal(parseCommand('show hatchback')?.value, 'hatchback');
  assert.equal(parseCommand('show EV')?.value, 'ev');
  assert.equal(parseCommand('make a sports coupe')?.value, 'coupe');
  assert.equal(parseCommand('build pickup truck')?.value, 'truck');
});

test('camera director clamps inside hall bounds, supports showcase orbit, and hides front wall when outside', () => {
  assert.equal(computeWallCutaway({ x: 0, y: 24, z: 48 }), true);
  assert.equal(computeWallCutaway({ x: 0, y: 4.5, z: 10 }), false);

  const clampedInside = clampCameraPosition({ x: 0, y: -2, z: 10 });
  assert.ok(clampedInside.y >= 1.05);

  const wide = getCameraPreset('overview', 1.6, 0);
  const mobile = getCameraPreset('overview', 0.5, 0);
  assert.ok(mobile.pos.z > wide.pos.z, 'Overview should pull back on narrow/portrait aspect');

  const showcase = getCameraPreset('showcase', 1.6, 0, null, 2.0);
  assert.equal(showcase.focusedZone, 5);
  assert.equal(showcase.look.x, 50);
  assert.ok(Math.hypot(showcase.pos.x - 50, showcase.pos.z) < 7);

  const workTour = getCameraPreset('tour', 1.6, 0, computeSimulationSnapshot(5));
  const shiftTour = getCameraPreset('tour', 1.6, 0, computeSimulationSnapshot(15.5));
  assert.ok(shiftTour.pos.z > workTour.pos.z, 'Auto tour should zoom in during work and pull back during transfer');
  assert.equal(getStationSubTask(1, 0.5, true), 'AGV line transfer (+20m)');
});

test('parseProductionRequirement validates input, detects model & color, and preserves unsupported specs honestly', () => {
  const emptyRes = parseProductionRequirement('   ', 'auto');
  assert.equal(emptyRes.valid, false);

  const suvRes = parseProductionRequirement(
    'Manufacture a premium metallic black electric SUV with a modern interior and large alloy wheels.',
    'auto'
  );
  assert.equal(suvRes.valid, true);
  assert.equal(suvRes.modelKey, 'suv');
  assert.equal(suvRes.colorMatched, true);
  assert.equal(suvRes.colorHex, 0x16181c);
  assert.ok([...suvRes.preservedNotes].includes('electric drivetrain'));
  assert.ok([...suvRes.preservedNotes].includes('custom interior trim'));
  assert.ok([...suvRes.preservedNotes].includes('custom wheel sizing'));

  const manualRes = parseProductionRequirement('Crimson red build', 'coupe');
  assert.equal(manualRes.valid, true);
  assert.equal(manualRes.modelKey, 'coupe');
  assert.equal(manualRes.colorHex, 0xa61c24);
});

test('cinematic entry enters smoothly beneath roof trusses and hands over seamlessly to Auto Tour Zone 1', () => {
  const startPose = getCinematicEntryPose(0, 1.6, 0);
  assert.equal(computeWallCutaway(startPose.pos), true, 'Cinematic entry must begin outside the factory');

  for (let i = 5; i <= 10; i++) {
    const pose = getCinematicEntryPose(i / 10, 1.6, 0);
    assert.ok(pose.pos.y < 11.8 && pose.pos.y > 1.8, 'Interior path must stay safely beneath 12.3m trusses');
    assert.ok(Math.abs(pose.pos.x) < 64 && pose.pos.z < 15.8, 'Interior segment must remain inside hall bounds');
  }

  const endPose = getCinematicEntryPose(1, 1.6, 0);
  const tourStart = getCameraPreset('tour', 1.6, -50, computeSimulationSnapshot(0), 0, 0);
  assert.ok(Math.abs(endPose.pos.x - tourStart.pos.x) < 1e-6);
  assert.ok(Math.abs(endPose.pos.y - tourStart.pos.y) < 1e-6);
  assert.ok(Math.abs(endPose.pos.z - tourStart.pos.z) < 1e-6);
  assert.ok(Math.abs(endPose.look.x - tourStart.look.x) < 1e-6);
});

test('computeTrackedVehicleTelemetry progresses accurately across all 6 zones and completes after Zone 6', () => {
  const carId = 5;
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(1), carId).statusMessage, 'Press and stamping initiated');
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(10), carId).statusMessage, 'Body structure under assembly');
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(17 + 8), carId).statusMessage, 'Welding in progress');
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(17 * 2 + 6), carId).statusMessage, 'Paint application in progress');
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(17 * 3 + 6), carId).statusMessage, 'Interior and exterior installation');
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(17 * 4 + 6), carId).statusMessage, 'Chassis and wheel installation');
  assert.equal(computeTrackedVehicleTelemetry(computeSimulationSnapshot(17 * 5 + 6), carId).statusMessage, 'Final quality inspection');

  const done = computeTrackedVehicleTelemetry(computeSimulationSnapshot(17 * 6 + 1), carId);
  assert.equal(done.completed, true);
  assert.equal(done.overallPct, 100);
  assert.equal(done.statusMessage, 'Manufacturing completed');
});

test('parseIntroRequirement parses model & color via command parser and falls back to default sedan', () => {
  const suvBlue = parseIntroRequirement('Build 1 SUV in metallic blue');
  assert.equal(suvBlue.modelKey, 'suv');
  assert.equal(suvBlue.colorMatched, true);
  assert.equal(suvBlue.colorHex, 0x183d78);
  assert.equal(suvBlue.orderTagText, 'Build 1 SUV in metallic blue');

  const evRed = parseIntroRequirement('Make an electric crossover in crimson red');
  assert.equal(evRed.modelKey, 'ev');
  assert.equal(evRed.colorHex, 0xa61c24);

  const unrecognized = parseIntroRequirement('Custom fleet order');
  assert.equal(unrecognized.modelKey, 'sedan');
  assert.equal(unrecognized.colorMatched, false);
  assert.equal(unrecognized.orderTagText, 'Custom fleet order');

  const empty = parseIntroRequirement('   ');
  assert.equal(empty.modelKey, 'sedan');
  assert.equal(empty.orderTagText, 'Default Sedan');
});

test('intro exterior idle drift & doorway fly-through never clip walls and hand over to Overview', () => {
  assert.ok(INTRO_FLY_DURATION_SEC >= 5 && INTRO_FLY_DURATION_SEC <= 6.5);
  const ext0 = getIntroExteriorPose(0, 1.6);
  const ext1 = getIntroExteriorPose(5, 1.6);
  assert.ok(ext0.pos.z > 24 && ext0.pos.y > 7, 'Exterior camera starts at slight high angle outside building');
  assert.ok(Math.hypot(ext1.pos.x - ext0.pos.x, ext1.pos.z - ext0.pos.z) > 0.2, 'Exterior camera has gentle idle drift');

  let passedDoorSafely = false;
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    const pose = getIntroFlythroughPose(t, 1.6);
    if (pose.pos.z >= 16.2 && pose.pos.z <= 19.8 && t < 0.60) {
      passedDoorSafely = true;
      assert.ok(pose.doorOpen > 0.99, `Door must be fully open before crossing z=18 (t=${t})`);
      assert.ok(
        Math.abs(pose.pos.x - INTRO_DOOR_CENTER_X) < INTRO_DOOR_HALF_WIDTH - 1.5,
        `Camera must stay well inside doorway width (x=${pose.pos.x})`
      );
      assert.ok(
        pose.pos.y > 1.2 && pose.pos.y < INTRO_DOOR_HEIGHT - 1.5,
        `Camera must stay cleanly under doorway lintel (y=${pose.pos.y})`
      );
      assert.equal(pose.frontWallAlpha, 1, 'Front wall must stay solid while crossing doorway');
    }
    if (t >= 0.56 && t <= 0.71) {
      assert.ok(pose.pos.z < 15.0 && pose.pos.y < 11.5, `Front wall fade must happen inside hall (z=${pose.pos.z})`);
    }
  }
  assert.equal(passedDoorSafely, true);

  const end = getIntroFlythroughPose(1, 1.6);
  const ov = getCameraPreset('overview', 1.6, 0);
  assert.equal(end.frontWallAlpha, 0);
  assert.ok(Math.abs(end.pos.x - ov.pos.x) < 1e-6);
  assert.ok(Math.abs(end.pos.y - ov.pos.y) < 1e-6);
  assert.ok(Math.abs(end.pos.z - ov.pos.z) < 1e-6);
});


