import { ZodError } from 'zod';
import { ApiError } from '../utils/apiError.js';

export const notFoundHandler = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (err, req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || undefined;

  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err?.code === '23505') {
    statusCode = 409;
    message = 'A record with that unique value already exists.';
  } else if (err?.code === '22P02') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  } else if (err?.code === '23503') {
    statusCode = 400;
    message = 'Referenced record does not exist.';
  } else if (err?.code === '23514') {
    statusCode = 400;
    message = 'Value violates database constraints.';
  } else if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired authentication token.';
  }

  // Never log secrets, auth headers, cookies, or passwords.
  if (statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl} -> ${statusCode}: ${message}`);
    if (process.env.NODE_ENV !== 'production' && err?.stack) {
      console.error(err.stack);
    }
  }

  const payload = {
    success: false,
    message,
    ...(details ? { details } : {}),
  };

  if (process.env.NODE_ENV !== 'production' && statusCode >= 500 && err?.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
};
