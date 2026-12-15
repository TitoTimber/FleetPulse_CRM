import { ApiError } from '../utils/apiError.js';

export const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'Validation failed', details));
    }
    req[source] = parsed.data;
    return next();
  };
