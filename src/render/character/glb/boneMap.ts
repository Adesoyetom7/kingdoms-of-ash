import type { Object3D } from 'three';
import type { BoneName } from '../skeleton';

/**
 * One vocabulary for every humanoid rig. Whatever a file calls its bones, they are looked up here and driven by the
 * same solver, so Ade, a Mixamo character, a Quaternius character or a commissioned model can be swapped freely.
 */
export type Joint = BoneName | 'clavL' | 'clavR' | 'armUpL' | 'armUpR' | 'foreTwL' | 'foreTwR' | 'legUpL' | 'legUpR' | 'toeL' | 'toeR' | `finger${1 | 2 | 3 | 4 | 5}${'a' | 'b' | 'c'}${'L' | 'R'}` | `hair${1 | 2 | 3 | 4}`;

const strip = (s: string) => s.toLowerCase().replace(/^(mixamorig\d*|def|org|bip0?1|character1?|armature)[:_\-. ]*/i, '').replace(/[^a-z0-9]/g, '');
const table = new Map<string, Joint>();
const add = (j: Joint, ...names: string[]) => { for (const n of [j, ...names]) table.set(strip(n), j); };

add('hips', 'Hips', 'pelvis', 'hip', 'spine.root');
add('spine', 'Spine', 'spine_01', 'abdomen', 'spine001'); add('chest', 'Spine2', 'spine_03', 'upperchest', 'torso', 'chest', 'spine003');
add('neck', 'Neck', 'neck_01', 'neck01'); add('head', 'Head');
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
for (const [S, side, u] of [['L', 'Left', 'l'], ['R', 'Right', 'r']] as const) {
  add(`clav${S}`, `${side}Shoulder`, `clavicle_${u}`, `Shoulder.${S}`, `shoulder${S}`);
  add(`arm${S}`, `${side}Arm`, `upperarm_${u}`, `UpperArm.${S}`, `upper_arm.${S}`, `${side}UpperArm`);
  add(`fore${S}`, `${side}ForeArm`, `lowerarm_${u}`, `LowerArm.${S}`, `forearm.${S}`, `${side}LowerArm`);
  add(`hand${S}`, `${side}Hand`, `hand_${u}`, `Hand.${S}`, `Palm.${S}`, `wrist.${S}`, `Fist.${S}`);
  add(`leg${S}`, `${side}UpLeg`, `thigh_${u}`, `UpperLeg.${S}`, `thigh.${S}`, `${side}UpperLeg`);
  add(`shin${S}`, `${side}Leg`, `calf_${u}`, `LowerLeg.${S}`, `shin.${S}`, `${side}LowerLeg`);
  add(`foot${S}`, `${side}Foot`, `foot_${u}`, `Foot.${S}`); add(`toe${S}`, `${side}ToeBase`, `ball_${u}`, `Toe.${S}`, `toe.${S}`, `toes.${S}`);
  FINGERS.forEach((f, i) => (['a', 'b', 'c'] as const).forEach((p, k) => {
    const j = `finger${(i + 1) as 1}${p}${S}` as Joint;
    add(j, `${side}Hand${f}${k + 1}`, `${f}_0${k + 1}_${u}`, `${f}${k + 1}.${S}`, `f_${f}.0${k + 1}.${S}`);
  }));
}
/** Two spine bones are enough for us; extra ones follow whichever mapped bone sits above them. */
export const jointOf = (name: string): Joint | undefined => table.get(strip(name));

export const REQUIRED: BoneName[] = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];

export function mapSkeleton(root: Object3D): Map<Joint, Object3D> {
  const out = new Map<Joint, Object3D>();
  root.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) return; const j = jointOf(o.name); if (j && !out.has(j)) out.set(j, o); });
  // Rigs with a short spine: borrow the nearest bone we do have.
  const kids = (o?: Object3D) => o?.parent ?? undefined;
  if (!out.has('chest') && out.has('spine')) out.set('chest', kids(out.get('neck')) ?? out.get('spine')!);
  if (!out.has('neck') && out.has('head')) out.set('neck', out.get('head')!);
  return out;
}
export const missing = (m: Map<Joint, Object3D>) => REQUIRED.filter((b) => !m.has(b));
