export const authLimiterOptions = {
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7' as const,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.' },
}

export const apiLimiterOptions = {
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 1000,
  standardHeaders: 'draft-7' as const,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes. Veuillez patienter.' },
}
