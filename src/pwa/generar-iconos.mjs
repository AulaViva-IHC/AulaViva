// Genera los íconos de la PWA desde el logo de Logo.astro (cuadro amarillo con la "A").
// sharp viene con Astro (lo usa para las imágenes). Uso: npm run pwa:iconos  → public/iconos/*.png (se suben a git; solo hace falta repetirlo si cambia el logo).
// "any": el logo tal cual (esquinas redondeadas). "maskable": fondo amarillo a sangre y la "A" dentro de la
// zona segura (el 80 % central), porque Android recorta el ícono en círculo o en gota.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const AMARILLO = '#FFD23F'; // --yellow
const TINTA = '#17153B'; // --tinta
const letra = `<path d="M12 30 20 10l8 20" fill="none" stroke="${TINTA}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="23" r="2.6" fill="${TINTA}"/>`;
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="${AMARILLO}"/>${letra}</svg>`;
// La "A" ocupa 16×20 de 40: con escala 0,7 queda dentro del círculo seguro (radio 0,4 del lado).
const mascara = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${AMARILLO}"/><g transform="translate(20 20) scale(0.7) translate(-20 -20)">${letra}</g></svg>`;
const apple = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${AMARILLO}"/><g transform="translate(20 20) scale(0.85) translate(-20 -20)">${letra}</g></svg>`;

const destino = new URL('../../public/iconos/', import.meta.url);
mkdirSync(destino, { recursive: true });
const salidas = [
  ['icono-192.png', logo, 192],
  ['icono-512.png', logo, 512],
  ['icono-maskable-512.png', mascara, 512],
  ['apple-touch-icon.png', apple, 180],
];
for (const [nombre, svg, lado] of salidas) {
  await sharp(Buffer.from(svg), { density: 72 * (lado / 40) }).resize(lado, lado).png().toFile(fileURLToPath(new URL(nombre, destino)));
  console.log('public/iconos/' + nombre);
}
