// -----------------------------------------------------------------------------
// Dashboard widget "Toyota vehicle" (manifest `widgets`, Gladys 5.1+).
//
// One instance per vehicle (its `device` setting). The content:
//   - live tiles bound to the device features (fuel or battery, range,
//     odometer): they follow the published states, nothing to refresh;
//   - a status list computed from the last known state (locks, doors,
//     windows, engine, charge, last update);
//   - buttons: lock or unlock, remote start or stop (with confirmation) and a
//     map link.
// src/integration.js nudges the widget after every new vehicle state.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { COMMAND_KEYS, VEHICLE_WIDGET } from './integration.js';
import { t } from './i18n.js';
import { FEATURES, vehicleIds } from './vehicle.js';

const logger = createLogger({ name: 'widgets' });

const L = {
  locks: { en: 'Doors lock', fr: 'Verrouillage', de: 'Verriegelung', es: 'Cierre' },
  locked: { en: 'Locked', fr: 'Verrouillé', de: 'Verriegelt', es: 'Cerrado' },
  unlocked: { en: 'Unlocked', fr: 'Déverrouillé', de: 'Entriegelt', es: 'Abierto' },
  doors: { en: 'Doors', fr: 'Portes', de: 'Türen', es: 'Puertas' },
  windows: { en: 'Windows', fr: 'Fenêtres', de: 'Fenster', es: 'Ventanillas' },
  open: { en: 'Open', fr: 'Ouvert', de: 'Offen', es: 'Abierto' },
  closed: { en: 'Closed', fr: 'Fermé', de: 'Geschlossen', es: 'Cerrado' },
  engine: { en: 'Engine', fr: 'Moteur', de: 'Motor', es: 'Motor' },
  running: { en: 'Running', fr: 'En marche', de: 'Läuft', es: 'En marcha' },
  stopped: { en: 'Stopped', fr: 'Arrêté', de: 'Aus', es: 'Apagado' },
  charge: { en: 'Charge', fr: 'Charge', de: 'Laden', es: 'Carga' },
  charging: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  notCharging: { en: 'Not charging', fr: 'Pas en charge', de: 'Lädt nicht', es: 'Sin cargar' },
  lastUpdate: { en: 'Last update', fr: 'Mise à jour', de: 'Aktualisiert', es: 'Actualizado' },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  fuel: { en: 'Fuel', fr: 'Carburant', de: 'Kraftstoff', es: 'Combustible' },
  battery: { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
  range: { en: 'Range', fr: 'Autonomie', de: 'Reichweite', es: 'Autonomía' },
  odometer: { en: 'Odometer', fr: 'Kilométrage', de: 'Kilometerstand', es: 'Odómetro' },
  lock: { en: 'Lock', fr: 'Verrouiller', de: 'Verriegeln', es: 'Cerrar' },
  unlock: { en: 'Unlock', fr: 'Déverrouiller', de: 'Entriegeln', es: 'Abrir' },
  start: { en: 'Start engine', fr: 'Démarrer', de: 'Motor starten', es: 'Arrancar' },
  stop: { en: 'Stop engine', fr: 'Arrêter', de: 'Motor stoppen', es: 'Apagar' },
  map: { en: 'Map', fr: 'Carte', de: 'Karte', es: 'Mapa' },
  pickVehicle: {
    en: 'Pick a vehicle in the widget settings.',
    fr: 'Choisissez un véhicule dans les réglages du widget.',
    de: 'Wählen Sie ein Fahrzeug in den Widget-Einstellungen.',
    es: 'Elija un vehículo en los ajustes del widget.',
  },
};

function statusOf(value, whenTrue, whenFalse, colorTrue, colorFalse) {
  if (value === null || value === undefined) {
    return { value: L.unknown, color: WIDGET_COLORS.NEUTRAL };
  }
  return value ? { value: whenTrue, color: colorTrue } : { value: whenFalse, color: colorFalse };
}

function formatDate(iso, language) {
  try {
    return new Date(iso).toLocaleString(language || 'en', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return new Date(iso).toISOString().slice(0, 16).replace('T', ' ');
  }
}

/** The widget content of one vehicle (exported for the tests). */
export function buildVehicleContent(toyota, entry, language = 'en') {
  const { info, state } = entry;
  const ids = vehicleIds(toyota.gladys, info.vin);
  const tile = (feature, label, icon) => ({
    type: 'value',
    label,
    icon,
    device_feature: ids.feature(feature),
  });
  // At most 3 tiles: with the heading, the status list and 3 buttons, the
  // content stays within the 8 components of the widget budget.
  const plugInHybrid = info.electric && state.fuel_level !== null;
  const components = [
    { type: 'text', variant: 'heading', text: info.name.slice(0, 40) },
    info.electric && !plugInHybrid
      ? tile(FEATURES.BATTERY_LEVEL, L.battery, 'battery-charging')
      : tile(FEATURES.FUEL_LEVEL, L.fuel, 'droplet'),
    plugInHybrid ? tile(FEATURES.BATTERY_LEVEL, L.battery, 'battery-charging') : null,
    tile(FEATURES.RANGE, L.range, 'navigation'),
    plugInHybrid ? null : tile(FEATURES.ODOMETER, L.odometer, 'activity'),
  ].filter(Boolean);

  const items = [];
  if (info.subscribed) {
    items.push(
      {
        label: L.locks,
        icon: 'lock',
        ...statusOf(
          state.locked,
          L.locked,
          L.unlocked,
          WIDGET_COLORS.SUCCESS,
          WIDGET_COLORS.WARNING,
        ),
      },
      {
        label: L.doors,
        icon: 'log-out',
        ...statusOf(
          state.doors_open,
          L.open,
          L.closed,
          WIDGET_COLORS.WARNING,
          WIDGET_COLORS.SUCCESS,
        ),
      },
      {
        label: L.windows,
        icon: 'wind',
        ...statusOf(
          state.windows_open,
          L.open,
          L.closed,
          WIDGET_COLORS.WARNING,
          WIDGET_COLORS.SUCCESS,
        ),
      },
      {
        label: L.engine,
        icon: 'power',
        ...statusOf(
          state.engine_running,
          L.running,
          L.stopped,
          WIDGET_COLORS.INFO,
          WIDGET_COLORS.NEUTRAL,
        ),
      },
    );
  }
  if (info.electric) {
    items.push({
      label: L.charge,
      icon: 'zap',
      ...statusOf(
        state.charging,
        L.charging,
        L.notCharging,
        WIDGET_COLORS.INFO,
        WIDGET_COLORS.NEUTRAL,
      ),
    });
  }
  if (state.last_update) {
    items.push({
      label: L.lastUpdate,
      icon: 'clock',
      value: formatDate(state.last_update, language).slice(0, 40),
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  if (items.length > 0) {
    components.push({ type: 'status', items });
  }

  if (info.subscribed) {
    // One lock button, toggling with the known state (lock when unsure).
    const unlock = state.locked === true;
    components.push(
      {
        type: 'button',
        label: unlock ? L.unlock : L.lock,
        icon: unlock ? 'unlock' : 'lock',
        style: unlock ? 'danger' : 'primary',
        action: { key: unlock ? 'unlock' : 'lock', confirm: true },
      },
      {
        type: 'button',
        label: state.engine_running ? L.stop : L.start,
        icon: 'power',
        style: 'secondary',
        action: { key: state.engine_running ? 'engine_stop' : 'engine_start', confirm: true },
      },
    );
  }
  if (state.latitude !== null && state.longitude !== null) {
    components.push({
      type: 'button',
      label: L.map,
      icon: 'map-pin',
      style: 'secondary',
      link: {
        url: `https://www.google.com/maps/search/?api=1&query=${state.latitude},${state.longitude}`,
      },
    });
  }
  return { ttl_seconds: 300, components };
}

export const WIDGETS = {
  [VEHICLE_WIDGET]: {
    async get(toyota, { settings, language }) {
      logger.debug(`onWidgetGet <- ${VEHICLE_WIDGET}`);
      const entry = toyota.findVehicle(settings?.device);
      if (!entry) {
        return {
          ttl_seconds: 300,
          components: [
            { type: 'text', text: settings?.device ? t('unknown_vehicle') : L.pickVehicle },
          ],
        };
      }
      return buildVehicleContent(toyota, entry, language);
    },

    // The vehicle is the one of the widget settings, never a button param:
    // a dashboard can hang on a wall, the action carries no user input.
    async action(toyota, { actionKey, settings }) {
      logger.info(`onWidgetAction <- ${VEHICLE_WIDGET}.${actionKey}`);
      if (!COMMAND_KEYS.includes(actionKey)) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const entry = toyota.findVehicle(settings?.device);
      if (!entry) {
        throw new Error(t('unknown_vehicle').en);
      }
      if (!(await toyota.runCommand(entry, actionKey))) {
        return t('no_subscription');
      }
      return t('command_sent');
    },
  },
};
