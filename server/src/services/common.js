import { DomainError } from '../domain/errors.js';

export const notFound = (message) => new DomainError('NOT_FOUND', message);
export const conflict = (message, code = 'CONFLICT') => new DomainError(code, message);
export const invalid = (message, details) => new DomainError('VALIDATION_ERROR', message, details);

/** Current instant and local day from the clock port. */
export const stamp = (clock) => ({ now: clock.now(), day: clock.today() });
