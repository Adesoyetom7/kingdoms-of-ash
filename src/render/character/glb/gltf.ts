import { TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Reads compressed or plain GLB. Images go through <img>, because strict hosting pages refuse to fetch blob addresses. */
export const gltf = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => {
  parser.textureLoader = new TextureLoader(parser.options.manager); return { name: 'KOA_images' };
});
