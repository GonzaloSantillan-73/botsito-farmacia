// Prueba de conexión con Plex Concentrador (wsplexcenter). SOLO CONSULTA:
// hace como máximo 3 pedidos GET (sucursales, una página de productos y una
// página de stock de una sucursal), no guarda nada en ningún lado y no muestra
// credenciales, host ni CUIT.
//
// Uso: node server/scripts/probarPlex.js [idSucursal]
// Requiere PLEX_API_HOST / PLEX_API_USER / PLEX_API_PASSWORD en el .env raíz.

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dir, '../../.env'), quiet: true });

const { PLEX_API_HOST, PLEX_API_USER, PLEX_API_PASSWORD } = process.env;

const faltantes = ['PLEX_API_HOST', 'PLEX_API_USER', 'PLEX_API_PASSWORD'].filter(k => !process.env[k]);
if (faltantes.length > 0) {
  console.error(`Faltan estas variables en el .env: ${faltantes.join(', ')}`);
  process.exit(1);
}

// Sin esto, el error de fetch ante una URL mal armada mostraría el host.
if (!/^https?:\/\//i.test(PLEX_API_HOST)) {
  console.error('PLEX_API_HOST tiene que empezar con http:// o https://');
  process.exit(1);
}

const consultar = async (endpoint, params = {}) => {
  const url = `${PLEX_API_HOST}/${endpoint}?${new URLSearchParams(params)}`;
  const inicio = Date.now();
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${PLEX_API_USER}:${PLEX_API_PASSWORD}`).toString('base64'),
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error(`Plex respondió HTTP ${res.status} en ${endpoint}.`);

  const data = await res.json().catch(() => {
    throw new Error(`Plex no devolvió JSON en ${endpoint}.`);
  });
  const respcode = data?.response?.respcode;
  if (respcode !== undefined && respcode !== '0') {
    throw new Error(`Plex devolvió respcode ${respcode} en ${endpoint}: ${data.response.respmsg}`);
  }

  console.log(`\n== ${endpoint} (${Date.now() - inicio} ms)`);
  return data?.response?.content ?? data;
};

const campos = (fila) => Object.keys(fila || {}).join(', ');

try {
  const { sucursales = [] } = await consultar('sucursales');
  console.log(`Sucursales: ${sucursales.length}`);
  console.log(`Campos: ${campos(sucursales[0])}`);
  for (const s of sucursales) console.log(`  ${s.idsucursal} - ${s.sucursal}`);

  const prod = await consultar('productos', { pagina: 1 });
  console.log(`Productos en la página ${prod.paginanro} de ${prod.totpaginas}: ${prod.productos?.length ?? 0}`);
  console.log(`Campos: ${campos(prod.productos?.[0])}`);

  const idSucursal = process.argv[2] || sucursales[0]?.idsucursal;
  if (idSucursal) {
    const stock = await consultar('stock', { sucursal: idSucursal, pagina: 1 });
    console.log(`Stock de la sucursal ${idSucursal}, página ${stock.pagina} de ${stock.total_paginas}: ${stock.productos?.length ?? 0}`);
    console.log(`Campos: ${campos(stock.productos?.[0])}`);
  }
} catch (err) {
  // err.cause trae el motivo de red (ENOTFOUND, ECONNREFUSED...) sin la URL.
  console.error(`\nLa prueba falló: ${err.message}${err.cause?.code ? ` (${err.cause.code})` : ''}`);
  process.exit(1);
}
