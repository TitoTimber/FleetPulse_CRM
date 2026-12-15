import rateLimit from 'express-rate-limit';

const resolveAuthMax = () => {
  const configured = Number.parseInt(process.env.AUTH_RATE_MAX, 10);
  if (Number.isFinite(configured) && configured > 0) {
    return configured;
  }
  return process.env.NODE_ENV === 'development' ? 200 : 20;
};

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: resolveAuthMax(),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many authentication requests. Please try again later.',
    });
  },
});

export const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'AI request limit reached. Please wait a few minutes before retrying.',
    });
  },
});
