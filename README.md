# Cuidado en familia

App web para organizar entre varias personas el cuidado de un familiar: medicación, turnos, terapias, trámites, gastos y papeles.

- `docs/`: la app. Se publica con GitHub Pages, sin paso de compilación.
- `supabase/`: estructura de la base, permisos y funciones.

El repositorio no contiene datos de personas ni claves secretas. La clave de `docs/js/config.js` es la publicable: sin un usuario invitado no da acceso, porque los permisos se aplican en la base.
