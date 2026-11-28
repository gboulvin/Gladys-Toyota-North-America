// -----------------------------------------------------------------------------
// User-facing texts, in the four languages of the Gladys UI. Gladys picks the
// user's language from the multi-language object (English as the fallback).
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

const MESSAGES = {
  code_sent: {
    en: 'A verification code was sent to you by Toyota (email or SMS). Type it in "Sign in — step 2".',
    fr: 'Toyota vous a envoyé un code de vérification (e-mail ou SMS). Saisissez-le dans « Connexion — étape 2 ».',
    de: 'Toyota hat Ihnen einen Bestätigungscode gesendet (E-Mail oder SMS). Geben Sie ihn in „Anmeldung — Schritt 2“ ein.',
    es: 'Toyota le ha enviado un código de verificación (correo o SMS). Introdúzcalo en «Inicio de sesión — paso 2».',
  },
  signed_in: {
    en: 'Signed in. {count} vehicle(s) found: add them from the Discovery tab.',
    fr: 'Connecté. {count} véhicule(s) trouvé(s) : ajoutez-les depuis l’onglet Découverte.',
    de: 'Angemeldet. {count} Fahrzeug(e) gefunden: Fügen Sie sie über den Reiter Erkennung hinzu.',
    es: 'Sesión iniciada. {count} vehículo(s) encontrado(s): añádalos desde la pestaña Descubrimiento.',
  },
  missing_credentials: {
    en: 'Fill in and save your Toyota email and password first.',
    fr: 'Renseignez et enregistrez d’abord votre e-mail et votre mot de passe Toyota.',
    de: 'Geben Sie zuerst Ihre Toyota-E-Mail und Ihr Passwort ein und speichern Sie sie.',
    es: 'Primero introduzca y guarde su correo y contraseña de Toyota.',
  },
  invalid_credentials: {
    en: 'Toyota refused the email, password or code. Check them and start again.',
    fr: 'Toyota a refusé l’e-mail, le mot de passe ou le code. Vérifiez-les et recommencez.',
    de: 'Toyota hat E-Mail, Passwort oder Code abgelehnt. Prüfen Sie die Angaben und beginnen Sie erneut.',
    es: 'Toyota rechazó el correo, la contraseña o el código. Revíselos y vuelva a empezar.',
  },
  invalid_code: {
    en: 'Invalid verification code. Ask for a new one with "Sign in — step 1".',
    fr: 'Code de vérification invalide. Demandez-en un nouveau avec « Connexion — étape 1 ».',
    de: 'Ungültiger Bestätigungscode. Fordern Sie mit „Anmeldung — Schritt 1“ einen neuen an.',
    es: 'Código de verificación no válido. Solicite uno nuevo con «Inicio de sesión — paso 1».',
  },
  no_pending_login: {
    en: 'No sign-in in progress: run "Sign in — step 1" first.',
    fr: 'Aucune connexion en cours : lancez d’abord « Connexion — étape 1 ».',
    de: 'Keine Anmeldung läuft: Führen Sie zuerst „Anmeldung — Schritt 1“ aus.',
    es: 'No hay ningún inicio de sesión en curso: ejecute primero «Inicio de sesión — paso 1».',
  },
  not_logged_in: {
    en: 'Not signed in to Toyota: run the two sign-in steps.',
    fr: 'Non connecté à Toyota : effectuez les deux étapes de connexion.',
    de: 'Nicht bei Toyota angemeldet: Führen Sie die zwei Anmeldeschritte aus.',
    es: 'Sin sesión en Toyota: realice los dos pasos de inicio de sesión.',
  },
  session_expired: {
    en: 'The Toyota session expired: run the two sign-in steps again.',
    fr: 'La session Toyota a expiré : refaites les deux étapes de connexion.',
    de: 'Die Toyota-Sitzung ist abgelaufen: Führen Sie die zwei Anmeldeschritte erneut aus.',
    es: 'La sesión de Toyota ha caducado: repita los dos pasos de inicio de sesión.',
  },
  auth_failed: {
    en: 'Sign-in to Toyota failed, check the integration logs.',
    fr: 'La connexion à Toyota a échoué, consultez les logs de l’intégration.',
    de: 'Die Anmeldung bei Toyota ist fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
    es: 'El inicio de sesión en Toyota falló, revise los registros de la integración.',
  },
  api_unreachable: {
    en: 'The Toyota servers did not answer, retrying at the next refresh.',
    fr: 'Les serveurs Toyota n’ont pas répondu, nouvel essai au prochain rafraîchissement.',
    de: 'Die Toyota-Server haben nicht geantwortet, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'Los servidores de Toyota no respondieron, se reintentará en la próxima actualización.',
  },
  refreshed: {
    en: '{count} vehicle(s) refreshed.',
    fr: '{count} véhicule(s) rafraîchi(s).',
    de: '{count} Fahrzeug(e) aktualisiert.',
    es: '{count} vehículo(s) actualizado(s).',
  },
  signed_out: {
    en: 'Signed out: the Toyota session was deleted from Gladys.',
    fr: 'Déconnecté : la session Toyota a été supprimée de Gladys.',
    de: 'Abgemeldet: Die Toyota-Sitzung wurde aus Gladys gelöscht.',
    es: 'Sesión cerrada: la sesión de Toyota se eliminó de Gladys.',
  },
  command_sent: {
    en: 'Command sent to the vehicle.',
    fr: 'Commande envoyée au véhicule.',
    de: 'Befehl an das Fahrzeug gesendet.',
    es: 'Orden enviada al vehículo.',
  },
  no_subscription: {
    en: 'This vehicle has no active Remote Connect subscription.',
    fr: 'Ce véhicule n’a pas d’abonnement Remote Connect actif.',
    de: 'Dieses Fahrzeug hat kein aktives Remote-Connect-Abonnement.',
    es: 'Este vehículo no tiene una suscripción Remote Connect activa.',
  },
  unknown_vehicle: {
    en: 'Unknown vehicle: refresh the vehicle list.',
    fr: 'Véhicule inconnu : rafraîchissez la liste des véhicules.',
    de: 'Unbekanntes Fahrzeug: Aktualisieren Sie die Fahrzeugliste.',
    es: 'Vehículo desconocido: actualice la lista de vehículos.',
  },
};

/**
 * The multi-language object of a message, `{name}` placeholders substituted.
 * @param {keyof typeof MESSAGES} key
 * @param {Record<string, string|number>} [vars]
 */
export function t(key, vars = {}) {
  const message = MESSAGES[key] ?? MESSAGES.auth_failed;
  return Object.fromEntries(
    Object.entries(message).map(([lang, text]) => [
      lang,
      text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match)),
    ]),
  );
}

export const MESSAGE_KEYS = Object.keys(MESSAGES);
