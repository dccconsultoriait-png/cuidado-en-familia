// Evita quedarse con una carga que empezó antes del cambio: si ya hay una en curso, hace otra al terminar.
export function latest(fn) {
  let current = null; let next = null
  const start = () => { current = fn().finally(() => { current = null }); return current }
  return () => {
    if (!current) return start()
    return (next ??= current.catch(() => {}).then(() => { next = null; return start() }))
  }
}
