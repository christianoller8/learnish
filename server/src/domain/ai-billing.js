// Which AI features are charged when a call times out (or is lost while pending). Pure: shared by the service and the repository.

/** Features whose timeouts count against the daily cap: the model may have worked (and been charged) until the cut. */
export const TIMEOUT_BILLED_FEATURES = Object.freeze(['generate', 'generate_repair', 'speaking']);

/** @param {string} feature */
export const timeoutIsBilled = (feature) => TIMEOUT_BILLED_FEATURES.includes(feature);
