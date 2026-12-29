import { agendaActions, renderAgenda } from './agenda.js'
import { contactActions } from './contacts.js'
import { diaryActions } from './diary.js'
import { emergencyActions } from './emergency.js'
import { homeActions, renderHome } from './home.js'
import { medActions, renderMeds } from './meds.js'
import { pillActions } from './pillbox.js'
import { files, procedureActions, renderProcedures } from './procedures.js'
import { renderTherapies, therapyActions } from './therapies.js'
import { noticeActions } from './notifications.js'
import { spendingActions } from './spending.js'
import { uploadActions } from './upload.js'
export const sections = { Inicio: renderHome, Agenda: renderAgenda, Medicación: renderMeds, Terapias: renderTherapies, Gestiones: renderProcedures, files }
export const sectionActions = { ...homeActions, ...agendaActions, ...medActions, ...therapyActions, ...procedureActions, ...emergencyActions, ...pillActions, ...uploadActions, ...spendingActions, ...noticeActions, ...diaryActions, ...contactActions }
