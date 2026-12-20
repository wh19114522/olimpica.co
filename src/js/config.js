/* Central runtime configuration — everything the operator tweaks lives here. */

export const PIXEL_ID = 'PIXEL_ID_PLACEHOLDER'; // ← reemplazar por el ID real del píxel
export const CURRENCY = 'COP';

export const STORE = {
  name: 'Olímpica',
  domain: 'https://annangourmet.makeup',
  support: 'servicioalcliente@olimpica.com.co',
  phone: '323 254 09 99',
};

/** true when the operator has already dropped a real pixel id in place */
export const PIXEL_READY = /^\d{6,20}$/.test(PIXEL_ID);
