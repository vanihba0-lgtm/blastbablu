import { type BodyProportions } from '../rig/HumanoidSkeletonFactory';
import { type BodyTemplateKind } from './CharacterDefinition';

/**
 * Provides the two fixed balanced human-proportion body templates
 * (Male and Female) while sharing the exact same skeleton hierarchy.
 */
export class BodyTemplateFactory {
  static getBaseProportions(template: BodyTemplateKind): BodyProportions {
    if (template === 'female') {
      return {
        heightScale: 0.95,
        shoulderWidth: 0.88,
        hipWidth: 1.04,
        chestDepth: 0.94,
        waistWidth: 0.84,
        armLengthScale: 0.96,
        legLengthScale: 1.01,
        headScale: 0.98,
        muscleBulk: 0.86,
      };
    }
    return {
      heightScale: 1.0,
      shoulderWidth: 1.04,
      hipWidth: 0.96,
      chestDepth: 1.0,
      waistWidth: 0.96,
      armLengthScale: 1.0,
      legLengthScale: 1.0,
      headScale: 1.0,
      muscleBulk: 1.0,
    };
  }
}
