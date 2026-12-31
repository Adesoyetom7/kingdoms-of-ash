import { AnimationClip, Bone, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { jointOf, mapSkeleton, missing } from '../src/render/character/glb/boneMap';
import { attackTime } from '../src/render/character/glb/clipPlayer';
import { readRest } from '../src/render/character/glb/rest';
import { playClip, retarget } from '../src/render/character/glb/retarget';
import { BONE_INDEX, newRig } from '../src/render/character/skeleton';

/** A tiny T-posed humanoid. `n` turns our joint into the naming of the rig under test. */
function humanoid(n: (part: string, side: '' | 'Left' | 'Right') => string) {
  const root = new Object3D(), bone = (parent: Object3D, name: string, x: number, y: number, z = 0) => { const b = new Bone(); b.name = name; b.position.set(x, y, z); parent.add(b); return b; };
  const hips = bone(root, n('Hips', ''), 0, 1), spine = bone(hips, n('Spine', ''), 0, 0.12), chest = bone(spine, n('Spine2', ''), 0, 0.25), neck = bone(chest, n('Neck', ''), 0, 0.2); bone(neck, n('Head', ''), 0, 0.1);
  for (const [side, s] of [['Left', 1], ['Right', -1]] as const) {
    const sh = bone(chest, n('Shoulder', side), 0.06 * s, 0.14), arm = bone(sh, n('Arm', side), 0.12 * s, 0), fore = bone(arm, n('ForeArm', side), 0.28 * s, 0); bone(fore, n('Hand', side), 0.26 * s, 0);
    const leg = bone(hips, n('UpLeg', side), 0.09 * s, -0.05), shin = bone(leg, n('Leg', side), 0, -0.45), foot = bone(shin, n('Foot', side), 0, -0.42); bone(foot, n('ToeBase', side), 0, -0.05, 0.14);
  }
  root.updateMatrixWorld(true); return root;
}
const mixamo = (p: string, s: string) => `mixamorig:${s}${p}`;
const QUAT: Record<string, string> = { Hips: 'pelvis', Spine: 'spine_01', Spine2: 'spine_03', Neck: 'neck_01', Head: 'Head', Shoulder: 'clavicle', Arm: 'upperarm', ForeArm: 'lowerarm', Hand: 'hand', UpLeg: 'thigh', Leg: 'calf', Foot: 'foot', ToeBase: 'ball' };
const quaternius = (p: string, s: string) => QUAT[p] + (s ? (s === 'Left' ? '_l' : '_r') : '');

describe('bone names', () => {
  it.each([['mixamorig:LeftForeArm', 'foreL'], ['mixamorigRightHand', 'handR'], ['upperarm_l', 'armL'], ['LowerLeg.R', 'shinR'], ['DEF-thigh.L', 'legL'], ['spine_03', 'chest']])('%s is %s', (name, joint) => expect(jointOf(name)).toBe(joint));
  it('finds a whole body in both libraries', () => { for (const n of [mixamo, quaternius]) expect(missing(mapSkeleton(humanoid(n)))).toEqual([]); });
});

describe('retargeting', () => {
  it('reads real proportions from any rest pose', () => { const { dim } = readRest(humanoid(mixamo)); expect(JSON.stringify(dim)).not.toMatch(/null/); });
  it('plays the same motion from differently named rigs', () => {
    const pose = (n: typeof mixamo) => {
      const root = humanoid(n), bend = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -1), name = n('Arm', 'Left');
      const clip = new AnimationClip('raise', 1, [new QuaternionKeyframeTrack(`${name.replace(':', '')}.quaternion`, [0, 1], [0, 0, 0, 1, ...bend.toArray()])]);
      root.traverse((o) => { o.name = o.name.replace(':', ''); });
      const dim = readRest(root).dim, c = retarget(clip, root); return { start: playClip(newRig(), c, 0, dim), end: playClip(newRig(), c, 1, dim) };
    };
    const a = pose(mixamo), b = pose(quaternius), i = BONE_INDEX.armL, k = BONE_INDEX.legL;
    expect(a.end.quat[i].angleTo(b.end.quat[i])).toBeLessThan(0.02);
    expect(a.start.quat[i].angleTo(a.end.quat[i])).toBeGreaterThan(0.8); // the arm moved
    expect(a.start.quat[k].angleTo(a.end.quat[k])).toBeLessThan(0.02); // and nothing else did
  });
});

describe('attack clips', () => {
  const clip = { from: 0.2, to: 1.8, hit: 0.9 };
  it('land their blow inside the damage window whatever the clip length', () => { const t = attackTime(clip, 2, 0.4 + 0.05, 0.4, 0.1, 0.5); expect(t).toBeGreaterThan(0.75); expect(t).toBeLessThan(1.05); });
  it('never run backwards', () => { let last = -1; for (let t = 0; t <= 1; t += 0.02) { const v = attackTime(clip, 2, t, 0.4, 0.1, 0.5); expect(v).toBeGreaterThanOrEqual(last); last = v; } });
});
