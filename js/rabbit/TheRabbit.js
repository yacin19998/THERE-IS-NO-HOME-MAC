// TheRabbit.js — public entry point. Drop this folder into any Three.js project:
//
//   import { TheRabbit } from './js/TheRabbit.js';
//   const rabbit = new TheRabbit({ height: 3 });
//   scene.add(rabbit.root);
//   rabbit.play('chase');            // idle | walk | run | chase | attack | catch
//   // in your render loop:  rabbit.update(deltaSeconds);
//
// Hierarchy: root > body > hipsMount > hips > spine > chest > (neck > head > jaw/ears/eyes,
// shoulders > elbows > wrists > hands > fingers) and hips > hips/knees/ankles > feet.
import * as THREE from 'three';
import { createRabbitMaterials } from './RabbitTextures.js';
import { buildBody } from './RabbitBody.js';
import { buildHead } from './RabbitHead.js';
import { bindAll } from './RabbitSkin.js';
import { RabbitAnimator } from './RabbitAnimator.js';

const NATIVE_HEIGHT = 3.0; // metres at scale 1

export class TheRabbit {
  constructor(opts = {}) {
    const { height = 3.0, quality = 1, castShadow = true } = opts;
    this.materials = createRabbitMaterials(quality);

    const rig = { skinGroups: [] };
    rig.root = new THREE.Group();
    rig.root.name = 'TheRabbit';
    rig.body = new THREE.Group();
    rig.body.name = 'body';
    rig.root.add(rig.body);

    buildBody(rig, this.materials);
    buildHead(rig, this.materials);
    bindAll(rig);

    rig.root.traverse((o) => {
      if (o.isMesh) { o.castShadow = castShadow && o.castShadow !== false; o.receiveShadow = true; }
    });

    this.rig = rig;
    this.root = rig.root;
    this.animator = new RabbitAnimator(rig);
    this.setHeight(height);
    this.animator.update(0.016);
  }

  get state() { return this.animator.state; }

  /** Switch animation. One-shots (attack, catch) return to `returnState` when done. */
  play(name, onComplete) { this.animator.setState(name, onComplete); }
  setReturnState(name) { this.animator.returnState = name; }
  setHeight(metres) { this.height = metres; this.root.scale.setScalar(metres / NATIVE_HEIGHT); }
  setSpeed(mult) { this.animator.speedScale = mult; }
  /** Make the eyes track a world-space point (pass null to release). */
  lookAt(worldPoint) { this.animator.lookTarget = worldPoint ? worldPoint.clone() : null; }
  update(dt) { this.animator.update(dt); }

  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.materials.all) {
      for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].dispose();
      m.dispose();
    }
  }
}
