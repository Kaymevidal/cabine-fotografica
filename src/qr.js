'use strict';

const QRCode = require('qrcode');
const config = require('./config');

let cache = null;

/** QR Code da pagina da cabine, em SVG, gerado uma vez e reaproveitado. */
async function qrDaCabine() {
  if (cache) return cache;
  const destino = `${config.PUBLIC_URL}/cabine`;
  const svg = await QRCode.toString(destino, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    color: { dark: '#0b1220', light: '#ffffff' },
  });
  cache = { destino, svg };
  return cache;
}

module.exports = { qrDaCabine };
