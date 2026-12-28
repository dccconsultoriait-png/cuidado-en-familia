// Última copia de los datos en este celular, para poder verlos sin señal. Se borra al salir o al perder el acceso.
const KEY = 'cf-datos'
export function save(x) { try { localStorage.setItem(KEY, JSON.stringify(x)) } catch { /* sin espacio: la app sigue igual */ } }
export function read() { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
export function clear() { for (const k of Object.keys(localStorage)) if (k.startsWith('cf-')) localStorage.removeItem(k) }
