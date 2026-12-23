import * as THREE from 'three';
import { GLOBE_R } from '@/map/data/sphere';

/** The size of anything that lies over the whole globe. Given by hand: left out, three.js measures it from every one of its points the first time it is seen, and that picture comes a tenth of a second late. */
export const wholeGlobe = (): THREE.Sphere => new THREE.Sphere(new THREE.Vector3(), GLOBE_R * 1.1);
