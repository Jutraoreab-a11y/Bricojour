/** Règles communes au navigateur et au serveur pour les comptes. */
export const EMAIL_RULE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PASSWORD_RULE = /^(?=.*\d).{8,72}$/
export const PASSWORD_HELP = '8 caractères minimum, dont un chiffre.'
