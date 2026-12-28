// Tomas marcadas sin señal. Se guardan con la hora real y se envían al volver la conexión.
const KEY = 'cf-pendientes'
const same = (a, b) => a.med === b.med && a.day === b.day && a.time === b.time
export function createQueue(storage) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY)) ?? [] } catch { return [] } }
  const write = (l) => storage.setItem(KEY, JSON.stringify(l))
  const drop = (d) => write(read().filter((x) => !same(x, d)))
  return {
    pending: read,
    add(d) { if (!read().some((x) => same(x, d))) write([...read(), d]) },
    async flush(send, member) {
      const rejected = []
      for (const d of read().filter((x) => x.member === member)) {
        try { await send(d); drop(d) } catch (e) {
          if (e.offline) break
          drop(d); rejected.push({ dose: d, message: e.message })
        }
      }
      return { rejected }
    },
  }
}
