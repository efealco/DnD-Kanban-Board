// The error entry point is small; importing the client here would pull the whole SDK into the main bundle.
import {
  APIConnectionError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  PermissionDeniedError,
  RateLimitError,
} from '@anthropic-ai/sdk/error';

/** The model declined to answer (stop_reason "refusal"). */
export class AIRefusalError extends Error {
  constructor() {
    super('The model declined this request.');
    this.name = 'AIRefusalError';
  }
}

/** The answer ran out of output tokens (stop_reason "max_tokens"). */
export class AITruncatedError extends Error {
  constructor() {
    super('The answer was cut off before it finished. Try a shorter request.');
    this.name = 'AITruncatedError';
  }
}

/** A structured answer was missing or did not match the expected schema. */
export class AIFormatError extends Error {
  constructor() {
    super('The model answered in an unexpected format. Try again.');
    this.name = 'AIFormatError';
  }
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof APIUserAbortError) return true;
  // DOMException is not always an Error instance across realms, so check the name directly.
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

/** Maps any thrown value to a message that is safe to show in the UI. */
export function describeAIError(error: unknown): string {
  if (error instanceof AuthenticationError) {
    return 'The API key was rejected. Check it in AI settings.';
  }
  if (error instanceof PermissionDeniedError) {
    return 'This API key does not have access to the model.';
  }
  if (error instanceof RateLimitError) {
    return 'Rate limit reached. Wait a moment and try again.';
  }
  if (error instanceof BadRequestError) {
    return 'The API rejected the request. Try a different phrasing.';
  }
  if (error instanceof APIConnectionError) {
    return 'Could not reach api.anthropic.com. Check your connection or content blockers.';
  }
  if (error instanceof APIError) {
    return `The Anthropic API returned an error (${error.status ?? 'unknown status'}). Try again.`;
  }
  if (error instanceof AIRefusalError || error instanceof AITruncatedError || error instanceof AIFormatError) {
    return error.message;
  }
  return 'Something went wrong while contacting the AI provider.';
}
