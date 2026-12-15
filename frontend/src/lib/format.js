const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const trimTrailingZero = (num) => {
  const fixed = num.toFixed(1);
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
};

/**
 * Formats integer paise into Indian Rupee currency format (e.g. ₹12,34,567).
 */
export const formatINR = (paise = 0) => {
  const rupees = Number(paise || 0) / 100;
  return inrFormatter.format(rupees);
};

/**
 * Compact INR formatter for charts and dense KPIs (e.g. ₹4.2L, ₹1.5Cr).
 */
export const formatINRCompact = (paise = 0) => {
  const rupees = Number(paise || 0) / 100;
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : '';

  if (abs >= 1e7) {
    return `${sign}₹${trimTrailingZero(abs / 1e7)}Cr`;
  }
  if (abs >= 1e5) {
    return `${sign}₹${trimTrailingZero(abs / 1e5)}L`;
  }
  if (abs >= 1e3) {
    return `${sign}₹${trimTrailingZero(abs / 1e3)}K`;
  }
  return formatINR(paise);
};

export const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

export const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
};

export const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};
